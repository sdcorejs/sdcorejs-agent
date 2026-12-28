# Plan - Visual craft cho template design và review UI

`draft` · revision 2 (supersedes `.sdcorejs/plans/workflow/2026-12-06-08-55-visual-craft.md`) · 15 tasks · 5 phases · workflow · spec `.sdcorejs/specs/workflow/2026-12-05-19-30-visual-craft.md` · architecture `.sdcorejs/architecture/workflow/2026-12-05-22-03-visual-craft.md`

> [!IMPORTANT]
> **Cần duyệt riêng trước khi chạy:** sửa `package.json`, chỉ thêm `test/e2e/visual-craft.test.mjs` vào script `test:e2e:repository` và `test:e2e:uiux`. Không thêm dependency, không đổi phiên bản, không đụng lockfile.

## Revision 2
Mechanical correction found by prepareExecution: every mutable repository step now carries the full plan-level prohibited_paths, and the thumbnail and mirror steps use EDIT (GENERATE does not authorize writes) restricted to the approved thumbnail and mirror globs. Tasks, paths, acceptance mapping and scope are unchanged.

## Scope
Thực hiện spec `spec-visual-craft-20261205-r1` theo architecture `architecture-visual-craft-20261205-r1`: thêm 10 rule UX-CRAFT, một module đo thuần và rubric 8 tiêu chí nối vào review, ui-self-review và vòng render-critique của Design; nâng renderer visual-library qua hợp đồng preview chỉ cộng thêm; chụp lại 42 thumbnail. `review-contract.mjs` giữ nguyên.

## Execution context
- Track `workflow` · target root kind `sdcorejs-agent-authoring-repo` · stack profile `markdown-skill-pack` · owner, host và integration owner `github.com/sdcorejs/sdcorejs-agent`.
- Gate architecture `required` (`public-api-contract`), parent là architecture đã duyệt (hash `sha256:v1:71f8dc433f05bb34fa79c15b832e913f289ec59cd5748f22c4c25d9ef0fc9939`).
- Coverage approach: post-hoc; mỗi đợt kết thúc bằng task test của chính nó trước khi sang đợt sau.
- Parallel candidates: không. C cần rule ID của A; B cần hằng số của C để test bằng nhau; mirror và `package.json` có một chủ duy nhất. Execution policy `sequential`.
- A-001 (đánh giá lúc lập plan): Playwright 1.63.0 có ở `portal-template/node_modules`, ghim Chromium 1243, bản này có trong cache `ms-playwright`. Xác nhận cuối ở TASK-011/012.
- Preflight trước khi sửa: `git status --short`, diffstat staged/unstaged, file untracked, branch, HEAD; lúc lập plan chỉ có các file `.sdcorejs` của spec, architecture và plan này đang untracked, không có thay đổi lạ.

## Merge và rollback
- **Đợt A** (TASK-001..003) merge độc lập. **Đợt C** (TASK-004..008) merge sau A.
- **Đợt B** (TASK-009..012) chỉ merge khi đủ 42 thumbnail mới và `npm run test:e2e:design-library` xanh. Thiếu khả năng trình duyệt thì B dừng, báo `NOT RUN`; A và C không bị ảnh hưởng.
- Rollback = revert commit; không có migration.

## Tasks

### Phase 1 - Đợt A · Rule craft
1. TASK-001 CREATE `_refs/design/uiux/craft.md` - Viết `UX-CRAFT-01`..`UX-CRAFT-10` theo đúng format rule uiux (heading `### UX-CRAFT-0N `), danh sách trope bị loại, khung "nhất quán với thang của dự án; bộ dự phòng chỉ khi không có token; sở thích vẫn advisory". Nhúng khối JSON có rào bằng `CRAFT_SCALE_FALLBACK` và `CRAFT_TROPES` theo PC-003. Chỉ tiếng Anh. [AC-001, AC-002]
2. TASK-002 EDIT `_refs/design/uiux/catalog.json`, `_refs/design/uiux/index.md`, `_refs/design/uiux/visual.md`, `_refs/design/frontend-design.md` (sau TASK-001) - Đăng ký `craft.md` trong catalog uiux để được chọn cho ngữ cảnh design và review UI; thêm mục index; liên kết từ `visual.md` và `frontend-design.md`. Không sửa câu "radius/màu là sở thích advisory" đang có. [AC-001, AC-002]
3. TASK-003 EDIT `test/e2e/uiux-knowledge.test.mjs` (sau TASK-002) - Test: đủ 10 heading rule, catalog chọn `craft.md`, có câu khung tương đối/dự phòng, không có văn xuôi phi tiếng Anh. Chạy `npm run test:e2e:uiux` (gồm các regression aesthetic-advisory hiện có). [AC-001, AC-002]

### Phase 2 - Đợt C · Probe, rubric và nối vào review/design
4. TASK-004 CREATE `_refs/shared/visual-craft.mjs` (sau TASK-003) - Module thuần theo PC-002: không câu `import` nào; `collectCraftRecords` tự đủ cho `page.evaluate`, chỉ đọc DOM/computed style; `scoreCraft`, `combineCraftScore`; hằng số đóng băng `CRAFT_SCALE_FALLBACK`, `CRAFT_DIMENSIONS`, `CRAFT_THRESHOLDS`, `CRAFT_TROPES`, `CRAFT_STATUS_TONES`; input sai ném `TypeError`; output sắp xếp ổn định. [AC-009]
5. TASK-005 CREATE `_refs/shared/review-visual-craft.md` (sau TASK-001, TASK-004) - Rubric: 8 tiêu chí ánh xạ UX-CRAFT, probe P-TYPE/P-SPACE/P-ALIGN/P-COLOR/P-ACTION/P-COMP, thang 0/1/2, ngưỡng 14/10, trần 13 khi có trope; mục phán đoán phải nêu vùng và ảnh chụp; ánh xạ finding theo D-003; review chỉ đọc; `aesthetic` trần Minor/Low/Info; trình duyệt vắng thì ghi `NOT RUN`. Nhúng JSON `CRAFT_DIMENSIONS` và `CRAFT_THRESHOLDS`. [AC-008]
6. TASK-006 EDIT `skills/shared/workflow/review.md`, `_refs/shared/ui-self-review.md` (sau TASK-005) - Nạp `review-visual-craft.md` khi phạm vi có UI; bước "After implementation" của ui-self-review chấm rubric trên vùng tác vụ. Giữ nguyên câu "sở thích thuần phong cách vẫn advisory" và tính chỉ đọc của review. Thêm ngắn gọn, chi tiết nằm ở rubric. [AC-002, AC-008]
7. TASK-007 EDIT `skills/tracks/design/sdcorejs-design.md`, `test/e2e/design-handoff-contract.test.mjs` (sau TASK-005) - Thêm vòng render → probe → chấm → sửa tiêu chí yếu nhất cho preview và handoff: tối đa 2 vòng, đạt 14/16 hoặc ghi deviation được chấp nhận (tiêu chí, lý do, người chấp nhận), thiếu trình duyệt thì ghi giới hạn. Không đổi cổng duyệt và ngữ nghĩa `design-feedback-only`. Test hợp đồng design tìm đủ các ý trên và câu cổng duyệt cũ còn nguyên. [AC-003]
8. TASK-008 CREATE `test/e2e/visual-craft.test.mjs`, EDIT `package.json` (sau TASK-004, TASK-005, TASK-006) - Test mới: source module không có `import`, collector không có token mạng/storage/ghi; cùng input → cùng output; chấm 2/1/0 và trần trope trên bản ghi tổng hợp; JSON trong `craft.md` và `review-visual-craft.md` bằng hằng số module (VAL-003); finding mẫu bốn loại qua `evaluateReviewContract`, finding `aesthetic` mức Important bị từ chối (VAL-005); `review.md` và `ui-self-review.md` liên kết rubric. `package.json`: chỉ thêm file test vào script `test:e2e:repository` và `test:e2e:uiux`. [AC-008, AC-009]

### Phase 3 - Đợt B · Hợp đồng preview và renderer
9. TASK-009 EDIT `_refs/design/visual-library/library.mjs`, `_refs/design/visual-library/preview.schema.json`, `_refs/design/visual-library/README.md` (sau TASK-008) - PC-001: thêm trường tùy chọn `column_roles`, `status_tones`, `navigation_icons`, `metrics[].delta/delta_tone/period`, token `success/warning/danger/info`, label `cancel/previous/results`. Chỉ mở rộng allow-list (`library.mjs:60`, `:102`, `:104`), tách allow-list metric khỏi danh sách bắt buộc (`:121`). Map chú thích mặc định theo lớp (nền, website, sample) và `OPTIONAL_PREVIEW_LABELS` trong `library.mjs`. Không thêm khóa vào `DEFAULT_*` hay `required` của schema. README ghi các trường mới. [AC-006]
10. TASK-010 EDIT `_refs/design/visual-library/styles.mjs`, `_refs/design/visual-library/styles-expanded.mjs`, `_refs/design/visual-library/render-pattern.mjs`, `_refs/design/visual-library/render-expanded.mjs`, `_refs/design/visual-library/sample-content.json` (sau TASK-009) - Nâng renderer cho cả hai họ: cỡ chữ theo thang rem (nội dung ≥ 12px, dữ liệu ≥ 13px, ≤ 6 cỡ, display chỉ cho hero web), spacing bước 4, badge tone + nhãn, icon SVG stroke inline, đúng một nút chính mỗi vùng, không card lồng card, KPI có delta và kỳ, ID mono, số tabular canh phải. `styles.mjs` xuất `CRAFT_RENDER_SCALE` và `CRAFT_RENDER_STATUS_TONES`, không import `visual-craft.mjs`. `sample-content.json`: chỉ đổi giá trị chữ, không đổi khóa hay độ dài mảng. [AC-004, AC-005]
11. TASK-011 EDIT `test/e2e/design-visual-library.test.mjs`, `test/e2e/design-visual-browser.mjs` (sau TASK-010) - Test thư viện: form một nút chính, detail không card lồng và không lặp danh sách (AC-005); input cũ và bundle bản địa hóa vẫn hợp lệ, tone lạ bị từ chối, bundle thiếu label mới không sinh chữ tiếng Anh (AC-006, VAL-001); hằng số `styles.mjs` bằng `visual-craft.mjs` (VAL-003); mọi cặp tone ≥ 4.5:1 dưới 7 theme (VAL-007). Test trình duyệt: chạy `collectCraftRecords` qua `page.evaluate` trên preview mặc định, khẳng định ngưỡng AC-004 bằng `scoreCraft`. [AC-004, AC-005, AC-006]

### Phase 4 - Đợt B · Thumbnail
12. TASK-012 GENERATE `_refs/design/visual-library/thumbnails/index.json`, `_refs/design/visual-library/thumbnails` (sau TASK-011) - Chụp lại 42 thumbnail: `node _refs/design/visual-library/capture-thumbnails.mjs --catalog --out .sdcorejs/tmp/visual-craft-thumbnails-r1` (thư mục mới, đã nằm trong gitignore) với `SDCOREJS_PLAYWRIGHT_MODULE`/`SDCOREJS_CHROMIUM_PATH` từ bằng chứng A-001. Kiểm đủ 42 PNG, rồi chép vào `thumbnails/`, thay `index.json`, xóa PNG cũ không còn trong index mới. Chạy `npm run test:e2e:design-library`. Không chụp được thì dừng đợt B, báo `NOT RUN`. [AC-007]

### Phase 5 - Mirror, bằng chứng thủ công, cổng cuối
13. TASK-013 GENERATE `.claude/skills`, `.claude/_refs`, `plugin/skills`, `plugin/_refs`, `codex/skills`, `.cursor/rules/sdcorejs-agent.mdc` (sau TASK-012) - Chạy `npm run sync:skills` để sinh lại mirror; không sửa mirror bằng tay. [AC-010]
14. TASK-014 CREATE `.sdcorejs/docs/workflow/2026-12-06-visual-craft-evidence.md` (sau TASK-013) - Kiểm thủ công AC-011: chụp `op-list-standard`, `op-dashboard-overview`, `op-form-sections` ở 1440px và 390px; chấm rubric (phần đo + phán đoán), mỗi màn ≥ 14/16; đặt cạnh board tương ứng của canvas; ghi deviation. Ảnh chụp để trong `.sdcorejs/tmp/` (không commit). Xác nhận A-003. [AC-011]
15. TASK-015 VERIFY `_refs/shared/review-contract.mjs` (sau TASK-014) - Cổng cuối: `npm run check:skills`, `npm run check:text-hygiene`, `npm run check:executable-references`, `npm run test:e2e:repository`, và `git diff --exit-code 719ee8224d8474fa62d53f884a7f9de8b262de2a -- _refs/shared/review-contract.mjs` (hợp đồng review không đổi). [AC-002, AC-008, AC-010]

## Acceptance mapping
- AC-001 (automated) → TASK-001, TASK-002, TASK-003 · uiux-knowledge tests pass with the new reference and rule IDs.
- AC-002 (automated) → TASK-001, TASK-002, TASK-003, TASK-006, TASK-015 · Existing aesthetic-advisory regression tests stay green.
- AC-003 (automated) → TASK-007 · A design contract test finds the loop, threshold, deviation record and browser limitation.
- AC-004 (automated) → TASK-010, TASK-011 · No content text below 12px, data cells at least 13px, at most six sizes, at least 90 percent spacing on the 4px step, one primary action per region.
- AC-005 (automated) → TASK-010, TASK-011 · Forms have one primary action and detail has no nested cards or duplicated list.
- AC-006 (automated) → TASK-009, TASK-011 · Unknown tones are rejected and localized bundles missing new labels emit no English text.
- AC-007 (automated) → TASK-012 · thumbnails/index.json binds the new revision and design-thumbnails tests pass.
- AC-008 (automated) → TASK-005, TASK-006, TASK-008, TASK-015 · Review stays read-only, review-contract.mjs is unchanged and finding mapping follows D-003.
- AC-009 (automated) → TASK-004, TASK-008 · Identical input yields identical scores; the collector performs no network or file writes.
- AC-010 (automated) → TASK-013, TASK-015 · English-only, mirror and npm run test:e2e:repository checks pass.
- AC-011 (manual) → TASK-014 · Each scores at least 14 of 16 on the rubric with captures attached.

## Verification
- `npm run test:e2e:uiux` - Craft rule registration, aesthetic-advisory regressions, uiux evidence (AC-001, AC-002).
- `node --test test/e2e/design-handoff-contract.test.mjs` - Design render-critique loop and unchanged gates (AC-003).
- `node --test test/e2e/visual-craft.test.mjs` - Probe determinism and safety, constant equality, finding mapping, review wiring (AC-008, AC-009).
- `npm run test:e2e:ui-self-review` - ui-self-review consumers still pass after the rubric link (INV-001).
- `npm run test:e2e:design-library` - Preview contract compatibility, renderer structure, tone contrast, thumbnail binding (AC-004 static, AC-005, AC-006, AC-007).
- `npm run test:e2e:design-browser -- .sdcorejs/tmp/visual-craft-browser` - Computed-style probe on default previews (AC-004 browser). Requires SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH.
- `node _refs/design/visual-library/capture-thumbnails.mjs --catalog --out .sdcorejs/tmp/visual-craft-thumbnails-r1` - Recapture all 42 default thumbnails (AC-007).
- `npm run sync:skills` - Regenerate mirrors (AC-010).
- `npm run check:skills` - Mirrors match source (AC-010).
- `npm run check:text-hygiene` - English-only and mojibake guard (INV-003).
- `npm run check:executable-references` - Referenced scripts and paths resolve.
- `npm run test:e2e:repository` - Repository suite green, including skill-authoring size budgets and thumbnails (AC-010).
- `git diff --exit-code 719ee8224d8474fa62d53f884a7f9de8b262de2a -- _refs/shared/review-contract.mjs` - Review contract unchanged (AC-008, D-003).
- Thủ công: TASK-014 chấm ba màn tham chiếu ≥ 14/16 và so với canvas (AC-011).
- Bỏ qua: `npm test` đầy đủ (Angular/NestJS/Next.js golden không bị đụng).

## Self-review
- Coverage hợp lệ ở stage `plan` (revision 2: điền `task_refs`/`evidence_refs`; D-001 thêm `validation_boundary` kind `none`; A-001 chuyển `confirmed`). Không đổi hay đánh số lại ID nào.
- Goal-backward: 4 goal, 15 task, approval-ready sau 3 vòng (vòng 1: justification không ánh xạ ngược, boundary thiếu AC/INV, coverage chưa có artifact duyệt; vòng 2–3: evidence ID không tồn tại trong record).
- Validation map: 12 hàng, hợp lệ khi kiểm với một bản duyệt coverage tạm trong bộ nhớ. Artifact duyệt coverage thật chỉ được tạo khi plan được duyệt.
- `validateArchitectureDraftPlanHandoff`, `validateRepositoryPlan` và round-trip của khối `plan_context` đều được chạy trên chính file này.
- Rủi ro: test giới hạn kích thước skill (`skill-authoring-contract`), nên phần thêm vào `sdcorejs-design.md` và `review.md` giữ ngắn, chi tiết đặt trong rubric. `ui-self-review.md` có test consumer riêng nên chạy `npm run test:e2e:ui-self-review`.

## plan_context

```yaml
plan_context:
  schema_version: 2
  source: sdcorejs-plan
  contract_id: visual-craft-20261205
  requirement_id: R-001
  track: workflow
  stack_profile: markdown-skill-pack
  target_root: .
  target_root_kind: sdcorejs-agent-authoring-repo
  owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  owner_repository_role: standalone
  owner_module_id: null
  execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
  integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  source_revision: 719ee8224d8474fa62d53f884a7f9de8b262de2a
  spec_draft_path: .sdcorejs/docs/workflow/2026-12-05-19-30-visual-craft-spec.md
  architecture_draft_path: .sdcorejs/docs/architecture/2026-12-05-22-03-visual-craft-architecture.md
  plan_draft_path: .sdcorejs/docs/workflow/2026-12-06-08-55-visual-craft-plan-r2.md
  approved_spec_path: .sdcorejs/specs/workflow/2026-12-05-19-30-visual-craft.md
  approved_spec_hash: sha256:v1:24e1bc5cc4ea2ebc578361680288a06766aa1f224c93853ab37c53ea1a6780e9
  approved_spec_reference:
    repository_id: github.com/sdcorejs/sdcorejs-agent
    artifact_id: spec-visual-craft-20261205-r1
    artifact_kind: spec
    revision: 719ee8224d8474fa62d53f884a7f9de8b262de2a
    approval_hash: sha256:v1:24e1bc5cc4ea2ebc578361680288a06766aa1f224c93853ab37c53ea1a6780e9
    repository_relative_path: .sdcorejs/specs/workflow/2026-12-05-19-30-visual-craft.md
  approved_architecture_path: .sdcorejs/architecture/workflow/2026-12-05-22-03-visual-craft.md
  approved_architecture_hash: sha256:v1:71f8dc433f05bb34fa79c15b832e913f289ec59cd5748f22c4c25d9ef0fc9939
  approved_architecture_reference:
    repository_id: github.com/sdcorejs/sdcorejs-agent
    artifact_id: architecture-visual-craft-20261205-r1
    artifact_kind: architecture
    revision: 719ee8224d8474fa62d53f884a7f9de8b262de2a
    approval_hash: sha256:v1:71f8dc433f05bb34fa79c15b832e913f289ec59cd5748f22c4c25d9ef0fc9939
    repository_relative_path: .sdcorejs/architecture/workflow/2026-12-05-22-03-visual-craft.md
  architecture_gate:
    valid: true
    required: true
    status: required
    signals:
      - public-api-contract
    bypass: null
    rationale: Adds optional fields to the closed preview schema and label/token bundles, plus a scoring module shared by Design, Review and ui-self-review.
    blockers: []
    blocker_messages: []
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
    approved_architecture_path: .sdcorejs/architecture/workflow/2026-12-05-22-03-visual-craft.md
    approved_architecture_hash: sha256:v1:71f8dc433f05bb34fa79c15b832e913f289ec59cd5748f22c4c25d9ef0fc9939
    owner_repository_id: github.com/sdcorejs/sdcorejs-agent
    owner_module_id: null
    execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
    integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
    trigger:
      required: true
      signals:
        - public-api-contract
      rationale: Adds optional fields to the closed preview schema and label/token bundles, plus a scoring module shared by Design, Review and ui-self-review.
    invariants:
      - id: INV-001
        statement: Review stays read-only and aesthetic findings never block.
        scope: sdcorejs-review, ui-self-review and review-contract.mjs
        owner: sdcorejs-review
        rationale: Craft findings reuse existing classifications per D-003.
        verification_method: review-contract.mjs unchanged; sample craft findings per classification pass evaluateReviewContract and an Important aesthetic finding is rejected.
        requirement_refs:
          - R-006
        decision_refs:
          - D-003
      - id: INV-002
        statement: Approval gates and design-feedback-only visual selection semantics remain unchanged.
        scope: sdcorejs-design, visual-library and visual companion
        owner: sdcorejs-design
        rationale: Craft scores are self-review evidence, not approval.
        verification_method: visual-offer, design-handoff-contract and design-visual-library tests pass.
        requirement_refs:
          - R-002
          - R-003
        decision_refs:
          - D-005
      - id: INV-003
        statement: Reusable skill and ref source stays English-only and locale-neutral.
        scope: skills/** and _refs/**
        owner: integration owner
        rationale: Pack source language rule from CLAUDE.md.
        verification_method: English-only and mirror checks in the repository suite.
        requirement_refs:
          - R-008
        decision_refs:
          - D-001
    boundaries:
      - id: B-001
        statement: The probe reports measurements only; hierarchy, data presentation and content realism are judgement items that cite region and capture.
        invariant_refs:
          - INV-001
      - id: B-002
        statement: Measurements compare against project tokens when present; the fallback scale applies only without tokens.
        invariant_refs:
          - INV-001
      - id: B-003
        statement: Annotation defaults apply only when their base array comes from the same defaults layer and is not overridden by input.
        invariant_refs:
          - INV-002
      - id: B-004
        statement: The renderer and visual-craft.mjs never import each other; visual-craft.mjs imports nothing.
        invariant_refs:
          - INV-002
    dependency_directions:
      - from: _refs/shared/review-visual-craft.md
        to: _refs/design/uiux/craft.md
        rationale: Rubric dimensions reference craft rule IDs only.
        invariant_refs:
          - INV-001
      - from: _refs/shared/ui-self-review.md and skills/shared/workflow/review.md
        to: _refs/shared/review-visual-craft.md
        rationale: Review consumers load the rubric for UI scope only.
        invariant_refs:
          - INV-001
      - from: visual-library tests
        to: _refs/shared/visual-craft.mjs
        rationale: Renderer output and exported scale constants are checked by the shared probe and constants; the renderer itself does not import the probe.
        invariant_refs:
          - INV-002
    data_state_owners:
      - subject: craft rule text
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_path: _refs/design/uiux/craft.md
        invariant_refs:
          - INV-003
      - subject: machine-readable scale, dimensions, thresholds, tropes and status tones
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_path: _refs/shared/visual-craft.mjs
        invariant_refs:
          - INV-001
      - subject: rubric text and finding mapping
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_path: _refs/shared/review-visual-craft.md
        invariant_refs:
          - INV-001
    public_contracts:
      - id: PC-001
        kind: api
        statement: Optional createPatternPreview inputs column_roles, status_tones, navigation_icons, metric delta, delta_tone and period, optional status tokens and cancel/previous/results labels. Nothing is added to DEFAULT_CONTENT, PREVIEW_LABELS, DEFAULT_TOKENS or schema required lists; only allow-lists grow.
        owner: sdcorejs-design (visual-library)
        compatibility: Inputs without the new fields keep validating and rendering; inherited annotations are dropped when their base array is overridden; localized bundles without new labels omit dependent elements. Previously created preview objects and screens stay stale on revision change as today.
        migration: None required; the library revision changes through the existing digest.
        invariant_refs:
          - INV-002
      - id: PC-002
        kind: api
        statement: visual-craft.mjs exports collectCraftRecords, scoreCraft, combineCraftScore and the constants CRAFT_SCALE_FALLBACK, CRAFT_DIMENSIONS, CRAFT_THRESHOLDS, CRAFT_TROPES and CRAFT_STATUS_TONES; pure, deterministic, TypeError on malformed input, no imports.
        owner: shared refs (integration owner)
        compatibility: New module; no existing consumer changes behavior.
        migration: None; consumers opt in by loading the rubric for UI scope.
        invariant_refs:
          - INV-001
      - id: PC-003
        kind: api
        statement: Rule IDs UX-CRAFT-01 to UX-CRAFT-10, the eight-dimension mapping and the fallback scale come from the visual-craft.mjs constants; craft.md, review-visual-craft.md and styles.mjs embed equal values.
        owner: sdcorejs-design (uiux knowledge)
        compatibility: New rule namespace; existing UX-* rule IDs are unchanged.
        migration: None; the uiux catalog gains one reference entry.
        invariant_refs:
          - INV-003
    security_trust_boundaries: []
    cross_repository_integration: []
    adopted_decision_refs:
      - D-002
      - D-003
      - D-004
      - D-005
      - D-006
    deferred_decision_refs: []
    assumption_refs:
      - A-001
      - A-002
      - A-003
    validation_obligations:
      - id: VAL-001
        expected_proof: Old examples and old localized createPatternPreview inputs validate and render; unknown enums, length mismatches and delta_tone without delta are rejected; an override of columns drops inherited column_roles; localized bundles missing new labels emit no English.
        owner: design-visual-library tests
        acceptance_criterion_refs:
          - AC-006
        invariant_refs:
          - INV-002
      - id: VAL-002
        expected_proof: Fixture records yield identical scores across runs; malformed input throws TypeError; collectCraftRecords source contains no fetch, XMLHttpRequest, storage or write calls; visual-craft.mjs has no import statements.
        owner: visual-craft tests
        acceptance_criterion_refs:
          - AC-009
        invariant_refs:
          - INV-001
      - id: VAL-003
        expected_proof: The fenced JSON in craft.md and review-visual-craft.md and the styles.mjs exported scale equal the visual-craft.mjs constants.
        owner: visual-craft and uiux-knowledge tests
        acceptance_criterion_refs:
          - AC-001
          - AC-002
        invariant_refs:
          - INV-003
      - id: VAL-004
        expected_proof: Default op-list, op-dashboard, op-form and op-detail previews at 1280px meet the measured thresholds via npm run test:e2e:design-browser, reported NOT RUN when no browser is available.
        owner: design browser test
        acceptance_criterion_refs:
          - AC-004
          - AC-005
        invariant_refs:
          - INV-002
      - id: VAL-005
        expected_proof: review-contract.mjs is unchanged; one sample craft finding per classification passes evaluateReviewContract and an Important aesthetic finding is rejected.
        owner: review-contract and uiux-knowledge tests
        acceptance_criterion_refs:
          - AC-008
        invariant_refs:
          - INV-001
      - id: VAL-006
        expected_proof: All 42 thumbnails are recaptured against the new library revision before wave B merges, and the full repository suite passes after mirror sync.
        owner: integration owner
        acceptance_criterion_refs:
          - AC-007
          - AC-010
        invariant_refs:
          - INV-003
      - id: VAL-007
        expected_proof: Every CRAFT_STATUS_TONES text/background pair reaches at least 4.5 to 1 under the project theme and all six shipped themes.
        owner: design-visual-library tests
        acceptance_criterion_refs:
          - AC-005
        invariant_refs:
          - INV-002
      - id: VAL-008
        expected_proof: Design guidance documents the render, probe, score and fix loop with the 14 of 16 threshold, two rounds and the browser limitation.
        owner: design contract test
        acceptance_criterion_refs:
          - AC-003
        invariant_refs:
          - INV-002
      - id: VAL-009
        expected_proof: A reviewer compares rendered op-list, op-dashboard, op-form and op-detail at 1280px and 390px with the canvas references and records a rubric score of at least 14 with captures.
        owner: reviewer
        acceptance_criterion_refs:
          - AC-011
        invariant_refs:
          - INV-002
    profile_sections:
      frontend_architecture_ref: null
      agent_architecture_ref: null
    change_control:
      revision: 1
      supersedes: null
  approved_plan_path: ""
  approved_plan_hash: ""
  supersedes: .sdcorejs/plans/workflow/2026-12-06-08-55-visual-craft.md
  decision_coverage:
    schema_version: 1
    revision: 2
    records:
      - id: R-001
        type: requirement
        statement: Add _refs/design/uiux/craft.md with UX-CRAFT-01..10 and a trope reject list, registered in the uiux catalog and index and linked from visual.md and frontend-design.md.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-001
          - TASK-002
          - TASK-003
      - id: R-002
        type: requirement
        statement: The design track scores rendered previews and handoffs with the craft rubric, fixes at most two rounds, and records accepted deviations or the browser limitation.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-007
      - id: R-003
        type: requirement
        statement: The visual-library renderer meets the craft rules for operational and website families.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-010
          - TASK-011
          - TASK-014
      - id: R-004
        type: requirement
        statement: The preview contract grows only through optional fields; existing previews, examples and localized bundles stay valid.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-009
          - TASK-011
      - id: R-005
        type: requirement
        statement: All 42 default thumbnails are recaptured and bound to the new library revision.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-012
          - TASK-014
      - id: R-006
        type: requirement
        statement: Add _refs/shared/review-visual-craft.md and load it for UI scope in sdcorejs-review and ui-self-review.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-005
          - TASK-006
          - TASK-008
          - TASK-015
      - id: R-007
        type: requirement
        statement: Add _refs/shared/visual-craft.mjs, a pure scorer over measured style records plus a read-only browser collector, with no new dependency.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-004
          - TASK-008
          - TASK-011
      - id: R-008
        type: requirement
        statement: Keep English-only source, synchronized mirrors and a green repository suite.
        source: authoritative-contract
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-003
          - TASK-013
          - TASK-015
      - id: AC-001
        type: acceptance-criterion
        statement: craft.md ships UX-CRAFT-01..10 in the uiux rule format and the catalog selects it.
        behavior: select-references returns the craft reference for craft or polish topics.
        expected_result: uiux-knowledge tests pass with the new reference and rule IDs.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-001
        task_refs:
          - TASK-001
          - TASK-002
          - TASK-003
      - id: AC-002
        type: acceptance-criterion
        statement: Craft rules measure consistency with project tokens and keep preferences advisory.
        behavior: Fallback values apply only when no source tokens exist.
        expected_result: Existing aesthetic-advisory regression tests stay green.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-001
          - R-006
        task_refs:
          - TASK-001
          - TASK-002
          - TASK-003
          - TASK-006
          - TASK-015
      - id: AC-003
        type: acceptance-criterion
        statement: Design guidance describes the render-critique loop.
        behavior: frontend-design Pass 2 and sdcorejs-design require render, probe, score and fix with threshold 14 of 16 and at most two rounds.
        expected_result: A design contract test finds the loop, threshold, deviation record and browser limitation.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-002
        task_refs:
          - TASK-007
      - id: AC-004
        type: acceptance-criterion
        statement: Default operational previews meet measured craft thresholds.
        behavior: op-list, op-dashboard, op-form and op-detail render at 1280px.
        expected_result: No content text below 12px, data cells at least 13px, at most six sizes, at least 90 percent spacing on the 4px step, one primary action per region.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-003
          - R-007
        task_refs:
          - TASK-010
          - TASK-011
      - id: AC-005
        type: acceptance-criterion
        statement: Rendered HTML carries the craft structures.
        behavior: Declared status columns render tone badges with labels, metrics show period and delta when supplied, navigation uses stroke icons or none.
        expected_result: Forms have one primary action and detail has no nested cards or duplicated list.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-003
        task_refs:
          - TASK-010
          - TASK-011
      - id: AC-006
        type: acceptance-criterion
        statement: The preview contract stays backward compatible.
        behavior: Old examples and old localized inputs without new keys validate and render; new fields are validated.
        expected_result: Unknown tones are rejected and localized bundles missing new labels emit no English text.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-004
        task_refs:
          - TASK-009
          - TASK-011
      - id: AC-007
        type: acceptance-criterion
        statement: Thumbnails match the new library revision.
        behavior: All 42 default thumbnails are recaptured.
        expected_result: thumbnails/index.json binds the new revision and design-thumbnails tests pass.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-005
        task_refs:
          - TASK-012
      - id: AC-008
        type: acceptance-criterion
        statement: The craft rubric is wired into review without changing the review contract.
        behavior: sdcorejs-review and ui-self-review load review-visual-craft.md only for UI scope.
        expected_result: Review stays read-only, review-contract.mjs is unchanged and finding mapping follows D-003.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-006
        task_refs:
          - TASK-005
          - TASK-006
          - TASK-008
          - TASK-015
      - id: AC-009
        type: acceptance-criterion
        statement: The craft probe is deterministic and safe.
        behavior: visual-craft.mjs scores fixture records and rejects malformed input.
        expected_result: Identical input yields identical scores; the collector performs no network or file writes.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-007
        task_refs:
          - TASK-004
          - TASK-008
      - id: AC-010
        type: acceptance-criterion
        statement: Pack hygiene holds.
        behavior: npm run sync:skills regenerates mirrors.
        expected_result: English-only, mirror and npm run test:e2e:repository checks pass.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-008
        task_refs:
          - TASK-013
          - TASK-015
      - id: AC-011
        type: acceptance-criterion
        statement: Rendered templates reach the canvas reference quality.
        behavior: A reviewer compares op-list, op-dashboard, op-form and op-detail at 1280px and 390px with the canvas references.
        expected_result: Each scores at least 14 of 16 on the rubric with captures attached.
        verification_kind: manual
        blocking: true
        requirement_refs:
          - R-003
          - R-005
        task_refs:
          - TASK-014
      - id: A-001
        type: assumption
        statement: A local Playwright module usable with the cached Chromium exists for browser tests and thumbnail capture.
        source: inferred
        confidence: high
        status: confirmed
        blocking: false
        evidence_refs:
          - EVIDENCE-MS-PLAYWRIGHT-CACHE
          - EVIDENCE-PLAYWRIGHT-1.63.0-PORTAL-TEMPLATE
        consequence_if_wrong: AC-007 and the browser part of AC-004 stay unverified until a module is available.
        validation_method: Locate the module path before execution and run the existing browser test.
        owner: executor
        rationale: Playwright 1.63.0 exists in the sibling portal-template node_modules and pins Chromium revision 1243, which is present in the ms-playwright cache. Final validation is the browser run in TASK-011 and TASK-012.
        impacted_refs:
          - AC-004
          - AC-007
      - id: A-002
        type: assumption
        statement: Preview consumers rely only on the published schema, so optional additions do not break them.
        source: inferred
        confidence: high
        status: proposed
        blocking: false
        evidence_refs:
          - EVIDENCE-PREVIEW-SCHEMA
        consequence_if_wrong: A consumer relying on undocumented output structure may need adjustment.
        validation_method: Render old examples and old localized inputs in tests.
        owner: executor
        rationale: The schema is closed and validated, which limits undocumented coupling.
        impacted_refs:
          - R-004
          - AC-006
      - id: A-003
        type: assumption
        statement: The canvas reference screens are the accepted aesthetic target.
        source: inferred
        confidence: medium
        status: proposed
        blocking: false
        evidence_refs:
          - EVIDENCE-CANVAS-9WC77szqgxEiRdu832yzBJ
        consequence_if_wrong: Renderer styling would need another revision round.
        validation_method: Spec approval and AC-011 comparison.
        owner: user
        rationale: The user chose the full scope after viewing the canvas.
        impacted_refs:
          - R-003
          - AC-011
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
        downstream_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        task_refs:
          - TASK-001
          - TASK-005
          - TASK-010
        validation_boundary:
          kind: none
          source_refs:
            - R-001
            - R-002
            - R-003
            - R-004
            - R-005
            - R-006
            - R-007
            - R-008
            - AC-001
            - AC-002
            - AC-003
            - AC-004
            - AC-005
            - AC-006
            - AC-007
            - AC-008
            - AC-009
            - AC-010
            - AC-011
            - INV-001
            - INV-002
            - INV-003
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
        downstream_refs:
          - R-001
          - AC-002
        task_refs:
          - TASK-001
          - TASK-002
          - TASK-003
          - TASK-010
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
        downstream_refs:
          - R-006
          - AC-008
        task_refs:
          - TASK-005
          - TASK-006
          - TASK-008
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
        downstream_refs:
          - R-004
          - AC-006
        task_refs:
          - TASK-009
          - TASK-011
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
        downstream_refs:
          - R-002
          - AC-003
        task_refs:
          - TASK-007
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
        downstream_refs:
          - R-007
          - AC-009
        task_refs:
          - TASK-004
          - TASK-008
      - id: INV-001
        type: invariant
        statement: Review stays read-only and aesthetic findings never block.
        protected_refs:
          - R-006
          - AC-008
        task_refs:
          - TASK-005
          - TASK-006
          - TASK-008
          - TASK-015
        evidence_refs:
          - EVIDENCE-005
          - EVIDENCE-006
          - EVIDENCE-008
          - EVIDENCE-015
      - id: INV-002
        type: invariant
        statement: Approval gates and design-feedback-only visual selection semantics remain unchanged.
        protected_refs:
          - R-002
          - R-003
        task_refs:
          - TASK-007
          - TASK-010
          - TASK-011
          - TASK-014
        evidence_refs:
          - EVIDENCE-007
          - EVIDENCE-010
          - EVIDENCE-011
          - EVIDENCE-016
      - id: INV-003
        type: invariant
        statement: Reusable skill and ref source stays English-only and locale-neutral.
        protected_refs:
          - R-008
          - AC-010
        task_refs:
          - TASK-003
          - TASK-013
          - TASK-015
        evidence_refs:
          - EVIDENCE-003
          - EVIDENCE-014
          - EVIDENCE-015
    history:
      - revision: 1
        active:
          - id: R-001
            type: requirement
          - id: R-002
            type: requirement
          - id: R-003
            type: requirement
          - id: R-004
            type: requirement
          - id: R-005
            type: requirement
          - id: R-006
            type: requirement
          - id: R-007
            type: requirement
          - id: R-008
            type: requirement
          - id: AC-001
            type: acceptance-criterion
          - id: AC-002
            type: acceptance-criterion
          - id: AC-003
            type: acceptance-criterion
          - id: AC-004
            type: acceptance-criterion
          - id: AC-005
            type: acceptance-criterion
          - id: AC-006
            type: acceptance-criterion
          - id: AC-007
            type: acceptance-criterion
          - id: AC-008
            type: acceptance-criterion
          - id: AC-009
            type: acceptance-criterion
          - id: AC-010
            type: acceptance-criterion
          - id: AC-011
            type: acceptance-criterion
          - id: A-001
            type: assumption
          - id: A-002
            type: assumption
          - id: A-003
            type: assumption
          - id: D-001
            type: decision
          - id: D-002
            type: decision
          - id: D-003
            type: decision
          - id: D-004
            type: decision
          - id: D-005
            type: decision
          - id: D-006
            type: decision
          - id: INV-001
            type: invariant
          - id: INV-002
            type: invariant
          - id: INV-003
            type: invariant
        tombstones: []
      - revision: 2
        active:
          - id: R-001
            type: requirement
          - id: R-002
            type: requirement
          - id: R-003
            type: requirement
          - id: R-004
            type: requirement
          - id: R-005
            type: requirement
          - id: R-006
            type: requirement
          - id: R-007
            type: requirement
          - id: R-008
            type: requirement
          - id: AC-001
            type: acceptance-criterion
          - id: AC-002
            type: acceptance-criterion
          - id: AC-003
            type: acceptance-criterion
          - id: AC-004
            type: acceptance-criterion
          - id: AC-005
            type: acceptance-criterion
          - id: AC-006
            type: acceptance-criterion
          - id: AC-007
            type: acceptance-criterion
          - id: AC-008
            type: acceptance-criterion
          - id: AC-009
            type: acceptance-criterion
          - id: AC-010
            type: acceptance-criterion
          - id: AC-011
            type: acceptance-criterion
          - id: A-001
            type: assumption
          - id: A-002
            type: assumption
          - id: A-003
            type: assumption
          - id: D-001
            type: decision
          - id: D-002
            type: decision
          - id: D-003
            type: decision
          - id: D-004
            type: decision
          - id: D-005
            type: decision
          - id: D-006
            type: decision
          - id: INV-001
            type: invariant
          - id: INV-002
            type: invariant
          - id: INV-003
            type: invariant
        tombstones: []
  goal_backward_review:
    schema_version: 1
    mode: sdcorejs-plan:goal-backward
    decision_coverage:
      schema_version: 1
      revision: 2
      records:
        - id: R-001
          type: requirement
          statement: Add _refs/design/uiux/craft.md with UX-CRAFT-01..10 and a trope reject list, registered in the uiux catalog and index and linked from visual.md and frontend-design.md.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-001
            - TASK-002
            - TASK-003
        - id: R-002
          type: requirement
          statement: The design track scores rendered previews and handoffs with the craft rubric, fixes at most two rounds, and records accepted deviations or the browser limitation.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-007
        - id: R-003
          type: requirement
          statement: The visual-library renderer meets the craft rules for operational and website families.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-010
            - TASK-011
            - TASK-014
        - id: R-004
          type: requirement
          statement: The preview contract grows only through optional fields; existing previews, examples and localized bundles stay valid.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-009
            - TASK-011
        - id: R-005
          type: requirement
          statement: All 42 default thumbnails are recaptured and bound to the new library revision.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-012
            - TASK-014
        - id: R-006
          type: requirement
          statement: Add _refs/shared/review-visual-craft.md and load it for UI scope in sdcorejs-review and ui-self-review.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-005
            - TASK-006
            - TASK-008
            - TASK-015
        - id: R-007
          type: requirement
          statement: Add _refs/shared/visual-craft.mjs, a pure scorer over measured style records plus a read-only browser collector, with no new dependency.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-004
            - TASK-008
            - TASK-011
        - id: R-008
          type: requirement
          statement: Keep English-only source, synchronized mirrors and a green repository suite.
          source: authoritative-contract
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-003
            - TASK-013
            - TASK-015
        - id: AC-001
          type: acceptance-criterion
          statement: craft.md ships UX-CRAFT-01..10 in the uiux rule format and the catalog selects it.
          behavior: select-references returns the craft reference for craft or polish topics.
          expected_result: uiux-knowledge tests pass with the new reference and rule IDs.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-001
          task_refs:
            - TASK-001
            - TASK-002
            - TASK-003
        - id: AC-002
          type: acceptance-criterion
          statement: Craft rules measure consistency with project tokens and keep preferences advisory.
          behavior: Fallback values apply only when no source tokens exist.
          expected_result: Existing aesthetic-advisory regression tests stay green.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-001
            - R-006
          task_refs:
            - TASK-001
            - TASK-002
            - TASK-003
            - TASK-006
            - TASK-015
        - id: AC-003
          type: acceptance-criterion
          statement: Design guidance describes the render-critique loop.
          behavior: frontend-design Pass 2 and sdcorejs-design require render, probe, score and fix with threshold 14 of 16 and at most two rounds.
          expected_result: A design contract test finds the loop, threshold, deviation record and browser limitation.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-002
          task_refs:
            - TASK-007
        - id: AC-004
          type: acceptance-criterion
          statement: Default operational previews meet measured craft thresholds.
          behavior: op-list, op-dashboard, op-form and op-detail render at 1280px.
          expected_result: No content text below 12px, data cells at least 13px, at most six sizes, at least 90 percent spacing on the 4px step, one primary action per region.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-003
            - R-007
          task_refs:
            - TASK-010
            - TASK-011
        - id: AC-005
          type: acceptance-criterion
          statement: Rendered HTML carries the craft structures.
          behavior: Declared status columns render tone badges with labels, metrics show period and delta when supplied, navigation uses stroke icons or none.
          expected_result: Forms have one primary action and detail has no nested cards or duplicated list.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-003
          task_refs:
            - TASK-010
            - TASK-011
        - id: AC-006
          type: acceptance-criterion
          statement: The preview contract stays backward compatible.
          behavior: Old examples and old localized inputs without new keys validate and render; new fields are validated.
          expected_result: Unknown tones are rejected and localized bundles missing new labels emit no English text.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-004
          task_refs:
            - TASK-009
            - TASK-011
        - id: AC-007
          type: acceptance-criterion
          statement: Thumbnails match the new library revision.
          behavior: All 42 default thumbnails are recaptured.
          expected_result: thumbnails/index.json binds the new revision and design-thumbnails tests pass.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-005
          task_refs:
            - TASK-012
        - id: AC-008
          type: acceptance-criterion
          statement: The craft rubric is wired into review without changing the review contract.
          behavior: sdcorejs-review and ui-self-review load review-visual-craft.md only for UI scope.
          expected_result: Review stays read-only, review-contract.mjs is unchanged and finding mapping follows D-003.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-006
          task_refs:
            - TASK-005
            - TASK-006
            - TASK-008
            - TASK-015
        - id: AC-009
          type: acceptance-criterion
          statement: The craft probe is deterministic and safe.
          behavior: visual-craft.mjs scores fixture records and rejects malformed input.
          expected_result: Identical input yields identical scores; the collector performs no network or file writes.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-007
          task_refs:
            - TASK-004
            - TASK-008
        - id: AC-010
          type: acceptance-criterion
          statement: Pack hygiene holds.
          behavior: npm run sync:skills regenerates mirrors.
          expected_result: English-only, mirror and npm run test:e2e:repository checks pass.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-008
          task_refs:
            - TASK-013
            - TASK-015
        - id: AC-011
          type: acceptance-criterion
          statement: Rendered templates reach the canvas reference quality.
          behavior: A reviewer compares op-list, op-dashboard, op-form and op-detail at 1280px and 390px with the canvas references.
          expected_result: Each scores at least 14 of 16 on the rubric with captures attached.
          verification_kind: manual
          blocking: true
          requirement_refs:
            - R-003
            - R-005
          task_refs:
            - TASK-014
        - id: A-001
          type: assumption
          statement: A local Playwright module usable with the cached Chromium exists for browser tests and thumbnail capture.
          source: inferred
          confidence: high
          status: confirmed
          blocking: false
          evidence_refs:
            - EVIDENCE-MS-PLAYWRIGHT-CACHE
            - EVIDENCE-PLAYWRIGHT-1.63.0-PORTAL-TEMPLATE
          consequence_if_wrong: AC-007 and the browser part of AC-004 stay unverified until a module is available.
          validation_method: Locate the module path before execution and run the existing browser test.
          owner: executor
          rationale: Playwright 1.63.0 exists in the sibling portal-template node_modules and pins Chromium revision 1243, which is present in the ms-playwright cache. Final validation is the browser run in TASK-011 and TASK-012.
          impacted_refs:
            - AC-004
            - AC-007
        - id: A-002
          type: assumption
          statement: Preview consumers rely only on the published schema, so optional additions do not break them.
          source: inferred
          confidence: high
          status: proposed
          blocking: false
          evidence_refs:
            - EVIDENCE-PREVIEW-SCHEMA
          consequence_if_wrong: A consumer relying on undocumented output structure may need adjustment.
          validation_method: Render old examples and old localized inputs in tests.
          owner: executor
          rationale: The schema is closed and validated, which limits undocumented coupling.
          impacted_refs:
            - R-004
            - AC-006
        - id: A-003
          type: assumption
          statement: The canvas reference screens are the accepted aesthetic target.
          source: inferred
          confidence: medium
          status: proposed
          blocking: false
          evidence_refs:
            - EVIDENCE-CANVAS-9WC77szqgxEiRdu832yzBJ
          consequence_if_wrong: Renderer styling would need another revision round.
          validation_method: Spec approval and AC-011 comparison.
          owner: user
          rationale: The user chose the full scope after viewing the canvas.
          impacted_refs:
            - R-003
            - AC-011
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
          downstream_refs:
            - R-001
            - R-002
            - R-003
            - R-004
            - R-005
            - R-006
            - R-007
            - R-008
            - AC-001
            - AC-002
            - AC-003
            - AC-004
            - AC-005
            - AC-006
            - AC-007
            - AC-008
            - AC-009
            - AC-010
            - AC-011
            - INV-001
            - INV-002
            - INV-003
          task_refs:
            - TASK-001
            - TASK-005
            - TASK-010
          validation_boundary:
            kind: none
            source_refs:
              - R-001
              - R-002
              - R-003
              - R-004
              - R-005
              - R-006
              - R-007
              - R-008
              - AC-001
              - AC-002
              - AC-003
              - AC-004
              - AC-005
              - AC-006
              - AC-007
              - AC-008
              - AC-009
              - AC-010
              - AC-011
              - INV-001
              - INV-002
              - INV-003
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
          downstream_refs:
            - R-001
            - AC-002
          task_refs:
            - TASK-001
            - TASK-002
            - TASK-003
            - TASK-010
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
          downstream_refs:
            - R-006
            - AC-008
          task_refs:
            - TASK-005
            - TASK-006
            - TASK-008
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
          downstream_refs:
            - R-004
            - AC-006
          task_refs:
            - TASK-009
            - TASK-011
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
          downstream_refs:
            - R-002
            - AC-003
          task_refs:
            - TASK-007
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
          downstream_refs:
            - R-007
            - AC-009
          task_refs:
            - TASK-004
            - TASK-008
        - id: INV-001
          type: invariant
          statement: Review stays read-only and aesthetic findings never block.
          protected_refs:
            - R-006
            - AC-008
          task_refs:
            - TASK-005
            - TASK-006
            - TASK-008
            - TASK-015
          evidence_refs:
            - EVIDENCE-005
            - EVIDENCE-006
            - EVIDENCE-008
            - EVIDENCE-015
        - id: INV-002
          type: invariant
          statement: Approval gates and design-feedback-only visual selection semantics remain unchanged.
          protected_refs:
            - R-002
            - R-003
          task_refs:
            - TASK-007
            - TASK-010
            - TASK-011
            - TASK-014
          evidence_refs:
            - EVIDENCE-007
            - EVIDENCE-010
            - EVIDENCE-011
            - EVIDENCE-016
        - id: INV-003
          type: invariant
          statement: Reusable skill and ref source stays English-only and locale-neutral.
          protected_refs:
            - R-008
            - AC-010
          task_refs:
            - TASK-003
            - TASK-013
            - TASK-015
          evidence_refs:
            - EVIDENCE-003
            - EVIDENCE-014
            - EVIDENCE-015
      history:
        - revision: 1
          active:
            - id: R-001
              type: requirement
            - id: R-002
              type: requirement
            - id: R-003
              type: requirement
            - id: R-004
              type: requirement
            - id: R-005
              type: requirement
            - id: R-006
              type: requirement
            - id: R-007
              type: requirement
            - id: R-008
              type: requirement
            - id: AC-001
              type: acceptance-criterion
            - id: AC-002
              type: acceptance-criterion
            - id: AC-003
              type: acceptance-criterion
            - id: AC-004
              type: acceptance-criterion
            - id: AC-005
              type: acceptance-criterion
            - id: AC-006
              type: acceptance-criterion
            - id: AC-007
              type: acceptance-criterion
            - id: AC-008
              type: acceptance-criterion
            - id: AC-009
              type: acceptance-criterion
            - id: AC-010
              type: acceptance-criterion
            - id: AC-011
              type: acceptance-criterion
            - id: A-001
              type: assumption
            - id: A-002
              type: assumption
            - id: A-003
              type: assumption
            - id: D-001
              type: decision
            - id: D-002
              type: decision
            - id: D-003
              type: decision
            - id: D-004
              type: decision
            - id: D-005
              type: decision
            - id: D-006
              type: decision
            - id: INV-001
              type: invariant
            - id: INV-002
              type: invariant
            - id: INV-003
              type: invariant
          tombstones: []
        - revision: 2
          active:
            - id: R-001
              type: requirement
            - id: R-002
              type: requirement
            - id: R-003
              type: requirement
            - id: R-004
              type: requirement
            - id: R-005
              type: requirement
            - id: R-006
              type: requirement
            - id: R-007
              type: requirement
            - id: R-008
              type: requirement
            - id: AC-001
              type: acceptance-criterion
            - id: AC-002
              type: acceptance-criterion
            - id: AC-003
              type: acceptance-criterion
            - id: AC-004
              type: acceptance-criterion
            - id: AC-005
              type: acceptance-criterion
            - id: AC-006
              type: acceptance-criterion
            - id: AC-007
              type: acceptance-criterion
            - id: AC-008
              type: acceptance-criterion
            - id: AC-009
              type: acceptance-criterion
            - id: AC-010
              type: acceptance-criterion
            - id: AC-011
              type: acceptance-criterion
            - id: A-001
              type: assumption
            - id: A-002
              type: assumption
            - id: A-003
              type: assumption
            - id: D-001
              type: decision
            - id: D-002
              type: decision
            - id: D-003
              type: decision
            - id: D-004
              type: decision
            - id: D-005
              type: decision
            - id: D-006
              type: decision
            - id: INV-001
              type: invariant
            - id: INV-002
              type: invariant
            - id: INV-003
              type: invariant
          tombstones: []
    goals:
      - id: G-001
        statement: Craft rules exist in the uiux knowledge base and are selected for design and UI review.
        task_refs:
          - TASK-001
          - TASK-002
          - TASK-003
      - id: G-002
        statement: Review, ui-self-review and the design track score rendered UI with one measurable rubric without changing the review contract.
        task_refs:
          - TASK-004
          - TASK-005
          - TASK-006
          - TASK-007
          - TASK-008
      - id: G-003
        statement: Visual-library templates render at the canvas reference quality through a backward-compatible preview contract with current thumbnails.
        task_refs:
          - TASK-009
          - TASK-010
          - TASK-011
          - TASK-012
          - TASK-014
      - id: G-004
        statement: The pack stays English-only with synchronized mirrors and a green repository suite.
        task_refs:
          - TASK-013
          - TASK-015
    tasks:
      - id: TASK-001
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies: []
        planned_paths:
          - _refs/design/uiux/craft.md
        planned_evidence:
          - id: EVIDENCE-001
            record_refs:
              - R-001
              - AC-001
              - AC-002
              - D-001
              - D-002
        justification_refs:
          - R-001
          - D-001
          - D-002
        enforces_invariant_refs: []
      - id: TASK-002
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-001
        planned_paths:
          - _refs/design/uiux/catalog.json
          - _refs/design/uiux/index.md
          - _refs/design/uiux/visual.md
          - _refs/design/frontend-design.md
        planned_evidence:
          - id: EVIDENCE-002
            record_refs:
              - R-001
              - AC-001
              - AC-002
              - D-002
        justification_refs:
          - R-001
          - D-002
        enforces_invariant_refs: []
      - id: TASK-003
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-002
        planned_paths:
          - test/e2e/uiux-knowledge.test.mjs
        planned_evidence:
          - id: EVIDENCE-003
            record_refs:
              - R-001
              - R-008
              - AC-001
              - AC-002
              - D-002
              - INV-003
        justification_refs:
          - R-001
          - R-008
        enforces_invariant_refs:
          - INV-003
      - id: TASK-004
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-003
        planned_paths:
          - _refs/shared/visual-craft.mjs
        planned_evidence:
          - id: EVIDENCE-004
            record_refs:
              - R-007
              - AC-009
              - D-006
        justification_refs:
          - R-007
          - D-006
        enforces_invariant_refs: []
      - id: TASK-005
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-001
          - TASK-004
        planned_paths:
          - _refs/shared/review-visual-craft.md
        planned_evidence:
          - id: EVIDENCE-005
            record_refs:
              - R-006
              - AC-008
              - D-001
              - D-003
              - INV-001
        justification_refs:
          - R-006
          - D-001
          - D-003
        enforces_invariant_refs:
          - INV-001
      - id: TASK-006
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-005
        planned_paths:
          - skills/shared/workflow/review.md
          - _refs/shared/ui-self-review.md
        planned_evidence:
          - id: EVIDENCE-006
            record_refs:
              - R-006
              - AC-002
              - AC-008
              - D-003
              - INV-001
        justification_refs:
          - R-006
          - D-003
        enforces_invariant_refs:
          - INV-001
      - id: TASK-007
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-005
        planned_paths:
          - skills/tracks/design/sdcorejs-design.md
          - test/e2e/design-handoff-contract.test.mjs
        planned_evidence:
          - id: EVIDENCE-007
            record_refs:
              - R-002
              - AC-003
              - D-005
              - INV-002
        justification_refs:
          - R-002
          - D-005
        enforces_invariant_refs:
          - INV-002
      - id: TASK-008
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-004
          - TASK-005
          - TASK-006
        planned_paths:
          - test/e2e/visual-craft.test.mjs
          - package.json
        planned_evidence:
          - id: EVIDENCE-008
            record_refs:
              - R-006
              - R-007
              - AC-008
              - AC-009
              - D-003
              - D-006
              - INV-001
        justification_refs:
          - R-006
          - R-007
          - D-003
          - D-006
        enforces_invariant_refs:
          - INV-001
      - id: TASK-009
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-008
        planned_paths:
          - _refs/design/visual-library/library.mjs
          - _refs/design/visual-library/preview.schema.json
          - _refs/design/visual-library/README.md
        planned_evidence:
          - id: EVIDENCE-009
            record_refs:
              - R-004
              - AC-006
              - D-004
        justification_refs:
          - R-004
          - D-004
        enforces_invariant_refs: []
      - id: TASK-010
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-009
        planned_paths:
          - _refs/design/visual-library/styles.mjs
          - _refs/design/visual-library/styles-expanded.mjs
          - _refs/design/visual-library/render-pattern.mjs
          - _refs/design/visual-library/render-expanded.mjs
          - _refs/design/visual-library/sample-content.json
        planned_evidence:
          - id: EVIDENCE-010
            record_refs:
              - R-003
              - AC-004
              - AC-005
              - D-001
              - D-002
              - INV-002
        justification_refs:
          - R-003
          - D-001
          - D-002
        enforces_invariant_refs:
          - INV-002
      - id: TASK-011
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-010
        planned_paths:
          - test/e2e/design-visual-library.test.mjs
          - test/e2e/design-visual-browser.mjs
        planned_evidence:
          - id: EVIDENCE-011
            record_refs:
              - R-003
              - R-004
              - AC-004
              - AC-005
              - AC-006
              - D-004
              - INV-002
          - id: EVIDENCE-012
            record_refs:
              - R-003
              - R-007
              - AC-004
        justification_refs:
          - R-003
          - R-004
          - R-007
          - D-004
        enforces_invariant_refs:
          - INV-002
      - id: TASK-012
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-011
        planned_paths:
          - _refs/design/visual-library/thumbnails/index.json
          - _refs/design/visual-library/thumbnails
        planned_evidence:
          - id: EVIDENCE-013
            record_refs:
              - R-005
              - AC-007
        justification_refs:
          - R-005
        enforces_invariant_refs: []
      - id: TASK-013
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-012
        planned_paths:
          - .claude/skills
          - .claude/_refs
          - plugin/skills
          - plugin/_refs
          - codex/skills
          - .cursor/rules/sdcorejs-agent.mdc
        planned_evidence:
          - id: EVIDENCE-014
            record_refs:
              - R-008
              - AC-010
              - INV-003
        justification_refs:
          - R-008
        enforces_invariant_refs:
          - INV-003
      - id: TASK-014
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-013
        planned_paths:
          - .sdcorejs/docs/workflow/2026-12-06-visual-craft-evidence.md
        planned_evidence:
          - id: EVIDENCE-016
            record_refs:
              - R-003
              - R-005
              - AC-011
              - INV-002
        justification_refs:
          - R-003
          - R-005
        enforces_invariant_refs:
          - INV-002
      - id: TASK-015
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-014
        planned_paths:
          - _refs/shared/review-contract.mjs
        planned_evidence:
          - id: EVIDENCE-015
            record_refs:
              - R-006
              - R-008
              - AC-002
              - AC-008
              - AC-010
              - INV-001
              - INV-003
        justification_refs:
          - R-006
          - R-008
        enforces_invariant_refs:
          - INV-001
          - INV-003
    repository_inventory:
      repositories:
        - repository_id: github.com/sdcorejs/sdcorejs-agent
          existing_paths:
            - _refs/design/uiux/catalog.json
            - _refs/design/uiux/index.md
            - _refs/design/uiux/visual.md
            - _refs/design/frontend-design.md
            - test/e2e/uiux-knowledge.test.mjs
            - skills/shared/workflow/review.md
            - _refs/shared/ui-self-review.md
            - skills/tracks/design/sdcorejs-design.md
            - test/e2e/design-handoff-contract.test.mjs
            - package.json
            - _refs/design/visual-library/library.mjs
            - _refs/design/visual-library/preview.schema.json
            - _refs/design/visual-library/README.md
            - _refs/design/visual-library/styles.mjs
            - _refs/design/visual-library/styles-expanded.mjs
            - _refs/design/visual-library/render-pattern.mjs
            - _refs/design/visual-library/render-expanded.mjs
            - _refs/design/visual-library/sample-content.json
            - test/e2e/design-visual-library.test.mjs
            - test/e2e/design-visual-browser.mjs
            - _refs/design/visual-library/thumbnails/index.json
            - _refs/design/visual-library/thumbnails
            - .claude/skills
            - .claude/_refs
            - plugin/skills
            - plugin/_refs
            - codex/skills
            - .cursor/rules/sdcorejs-agent.mdc
            - _refs/shared/review-contract.mjs
          intended_new_paths:
            - path: _refs/design/uiux/craft.md
              owner_task_id: TASK-001
            - path: _refs/shared/visual-craft.mjs
              owner_task_id: TASK-004
            - path: _refs/shared/review-visual-craft.md
              owner_task_id: TASK-005
            - path: test/e2e/visual-craft.test.mjs
              owner_task_id: TASK-008
            - path: .sdcorejs/docs/workflow/2026-12-06-visual-craft-evidence.md
              owner_task_id: TASK-014
    critique_history:
      - round: 1
        checker_version: sdcorejs-plan:goal-backward:v1
        blockers:
          - task-003-justification-unmapped
          - validation-boundary-source-missing
          - validation-map-coverage-approval-missing
        resolved_blockers: []
        unresolved_blockers:
          - task-003-justification-unmapped
          - validation-boundary-source-missing
          - validation-map-coverage-approval-missing
      - round: 2
        checker_version: sdcorejs-plan:goal-backward:v1
        blockers:
          - task-003-justification-unmapped
          - validation-boundary-source-missing
          - validation-map-coverage-approval-missing
          - validation-map-evidence-dangling
        resolved_blockers:
          - task-003-justification-unmapped
          - validation-boundary-source-missing
          - validation-map-coverage-approval-missing
        unresolved_blockers:
          - validation-map-evidence-dangling
      - round: 3
        checker_version: sdcorejs-plan:goal-backward:v1
        blockers:
          - validation-map-evidence-dangling
        resolved_blockers:
          - validation-map-evidence-dangling
        unresolved_blockers: []
  validation_map:
    - requirement_id: R-001
      acceptance_criterion_id: AC-001
      invariant_refs: []
      risk: craft-rule-registration
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-craft-rules-catalog
      planned_command: npm run test:e2e:uiux
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: uiux-knowledge tests pass with the new reference and rule IDs.
      status: covered
      evidence_refs:
        - EVIDENCE-003
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-001
      acceptance_criterion_id: AC-002
      invariant_refs: []
      risk: aesthetic-advisory-regression
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-craft-relative-advisory
      planned_command: npm run test:e2e:uiux
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Existing aesthetic-advisory regression tests stay green.
      status: covered
      evidence_refs:
        - EVIDENCE-003
        - EVIDENCE-006
        - EVIDENCE-015
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-002
      acceptance_criterion_id: AC-003
      invariant_refs:
        - INV-002
      risk: design-gate-semantics
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-design-render-critique-loop
      planned_command: node --test test/e2e/design-handoff-contract.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: A design contract test finds the loop, threshold, deviation record and browser limitation.
      status: covered
      evidence_refs:
        - EVIDENCE-007
        - EVIDENCE-010
        - EVIDENCE-011
        - EVIDENCE-016
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-003
      acceptance_criterion_id: AC-004
      invariant_refs:
        - INV-002
      risk: renderer-craft-thresholds
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
        - integration
      case_ids:
        - case-renderer-craft-static
      planned_command: npm run test:e2e:design-library
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: No content text below 12px, data cells at least 13px, at most six sizes, at least 90 percent spacing on the 4px step, one primary action per region. Static proof covers emitted CSS scale and rendered HTML structure.
      status: covered
      evidence_refs:
        - EVIDENCE-007
        - EVIDENCE-010
        - EVIDENCE-011
        - EVIDENCE-016
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-003
      acceptance_criterion_id: AC-004
      invariant_refs:
        - INV-002
      risk: renderer-craft-thresholds-browser
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - browser-e2e
      case_ids:
        - case-renderer-craft-browser-probe
      planned_command: npm run test:e2e:design-browser -- .sdcorejs/tmp/visual-craft-browser
      command_source: package.json
      cwd: .
      evidence_class: SUPPLEMENTAL_SMOKE
      automation: automated
      expected_proof: No content text below 12px, data cells at least 13px, at most six sizes, at least 90 percent spacing on the 4px step, one primary action per region. Measured from computed styles with SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH set; a missing browser is reported NOT RUN, never pass.
      status: covered
      evidence_refs:
        - EVIDENCE-007
        - EVIDENCE-010
        - EVIDENCE-011
        - EVIDENCE-016
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-003
      acceptance_criterion_id: AC-005
      invariant_refs:
        - INV-002
      risk: renderer-structure
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-renderer-single-primary-no-nesting
      planned_command: npm run test:e2e:design-library
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Forms have one primary action and detail has no nested cards or duplicated list.
      status: covered
      evidence_refs:
        - EVIDENCE-007
        - EVIDENCE-010
        - EVIDENCE-011
        - EVIDENCE-016
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-004
      acceptance_criterion_id: AC-006
      invariant_refs: []
      risk: preview-contract-compatibility
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-preview-contract-additive
      planned_command: npm run test:e2e:design-library
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Unknown tones are rejected and localized bundles missing new labels emit no English text.
      status: covered
      evidence_refs:
        - EVIDENCE-011
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-005
      acceptance_criterion_id: AC-007
      invariant_refs: []
      risk: thumbnail-revision-binding
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - integration
      case_ids:
        - case-thumbnails-current-revision
      planned_command: npm run test:e2e:design-library
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: thumbnails/index.json binds the new revision and design-thumbnails tests pass.
      status: covered
      evidence_refs: []
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-006
      acceptance_criterion_id: AC-008
      invariant_refs:
        - INV-001
      risk: review-contract-and-read-only
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-rubric-wiring-finding-mapping
      planned_command: node --test test/e2e/visual-craft.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Review stays read-only, review-contract.mjs is unchanged and finding mapping follows D-003.
      status: covered
      evidence_refs:
        - EVIDENCE-005
        - EVIDENCE-006
        - EVIDENCE-008
        - EVIDENCE-015
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-007
      acceptance_criterion_id: AC-009
      invariant_refs: []
      risk: probe-determinism-safety
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-probe-deterministic-safe
      planned_command: node --test test/e2e/visual-craft.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Identical input yields identical scores; the collector performs no network or file writes.
      status: covered
      evidence_refs:
        - EVIDENCE-008
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-008
      acceptance_criterion_id: AC-010
      invariant_refs:
        - INV-003
      risk: pack-hygiene
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
        - integration
      case_ids:
        - case-pack-hygiene-suite
      planned_command: npm run test:e2e:repository
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: English-only, mirror and npm run test:e2e:repository checks pass. Also npm run check:skills and npm run check:text-hygiene.
      status: covered
      evidence_refs:
        - EVIDENCE-003
        - EVIDENCE-014
        - EVIDENCE-015
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-003
      acceptance_criterion_id: AC-011
      invariant_refs:
        - INV-002
      risk: reference-quality
      boundary:
        kind: none
        source_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - AC-001
          - AC-002
          - AC-003
          - AC-004
          - AC-005
          - AC-006
          - AC-007
          - AC-008
          - AC-009
          - AC-010
          - AC-011
          - INV-001
          - INV-002
          - INV-003
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - ui-evidence-capture
      case_ids:
        - case-canvas-reference-comparison
      planned_command: null
      command_source: manual
      cwd: .
      evidence_class: SUPPLEMENTAL_SMOKE
      automation: manual
      expected_proof: Each scores at least 14 of 16 on the rubric with captures attached.
      status: covered
      evidence_refs:
        - EVIDENCE-007
        - EVIDENCE-010
        - EVIDENCE-011
        - EVIDENCE-016
      rationale: Visual quality against the accepted canvas needs human judgement on hierarchy, data and content; measured dimensions come from the probe.
      owner: sdcorejs-agent maintainer (session user)
      acknowledgement_required: true
      module_e2e: false
      module_id: null
      owner_repository_id: null
  task_count: 15
  phase_count: 5
  dependency_order: &a1
    - TASK-001
    - TASK-002
    - TASK-003
    - TASK-004
    - TASK-005
    - TASK-006
    - TASK-007
    - TASK-008
    - TASK-009
    - TASK-010
    - TASK-011
    - TASK-012
    - TASK-013
    - TASK-014
    - TASK-015
  gitlink_updates_in_scope: false
  allowed_paths:
    - _refs/design/uiux/craft.md
    - _refs/design/uiux/catalog.json
    - _refs/design/uiux/index.md
    - _refs/design/uiux/visual.md
    - _refs/design/frontend-design.md
    - test/e2e/uiux-knowledge.test.mjs
    - _refs/shared/visual-craft.mjs
    - _refs/shared/review-visual-craft.md
    - skills/shared/workflow/review.md
    - _refs/shared/ui-self-review.md
    - skills/tracks/design/sdcorejs-design.md
    - test/e2e/design-handoff-contract.test.mjs
    - test/e2e/visual-craft.test.mjs
    - package.json
    - _refs/design/visual-library/library.mjs
    - _refs/design/visual-library/preview.schema.json
    - _refs/design/visual-library/README.md
    - _refs/design/visual-library/styles.mjs
    - _refs/design/visual-library/styles-expanded.mjs
    - _refs/design/visual-library/render-pattern.mjs
    - _refs/design/visual-library/render-expanded.mjs
    - _refs/design/visual-library/sample-content.json
    - test/e2e/design-visual-library.test.mjs
    - test/e2e/design-visual-browser.mjs
    - .sdcorejs/docs/workflow/2026-12-06-visual-craft-evidence.md
    - _refs/design/visual-library/thumbnails/**
    - .claude/skills/**
    - .claude/_refs/**
    - plugin/skills/**
    - plugin/_refs/**
    - codex/skills/**
    - .cursor/rules/sdcorejs-agent.mdc
    - .claude/sdcorejs-harness.json
    - plugin/sdcorejs-harness.json
    - codex/sdcorejs-harness.json
    - .cursor/sdcorejs-harness.json
    - .github/sdcorejs-harness.json
    - .sdcorejs/tmp/visual-craft-browser/**
    - .sdcorejs/tmp/visual-craft-captures/**
    - .sdcorejs/tmp/visual-craft-thumbnails-r1/**
  path_operations:
    - path: _refs/design/uiux/craft.md
      operation: create
      owner_task_id: TASK-001
    - path: _refs/design/uiux/catalog.json
      operation: edit
      owner_task_id: TASK-002
    - path: _refs/design/uiux/index.md
      operation: edit
      owner_task_id: TASK-002
    - path: _refs/design/uiux/visual.md
      operation: edit
      owner_task_id: TASK-002
    - path: _refs/design/frontend-design.md
      operation: edit
      owner_task_id: TASK-002
    - path: test/e2e/uiux-knowledge.test.mjs
      operation: edit
      owner_task_id: TASK-003
    - path: _refs/shared/visual-craft.mjs
      operation: create
      owner_task_id: TASK-004
    - path: _refs/shared/review-visual-craft.md
      operation: create
      owner_task_id: TASK-005
    - path: skills/shared/workflow/review.md
      operation: edit
      owner_task_id: TASK-006
    - path: _refs/shared/ui-self-review.md
      operation: edit
      owner_task_id: TASK-006
    - path: skills/tracks/design/sdcorejs-design.md
      operation: edit
      owner_task_id: TASK-007
    - path: test/e2e/design-handoff-contract.test.mjs
      operation: edit
      owner_task_id: TASK-007
    - path: test/e2e/visual-craft.test.mjs
      operation: create
      owner_task_id: TASK-008
    - path: package.json
      operation: edit
      owner_task_id: TASK-008
    - path: _refs/design/visual-library/library.mjs
      operation: edit
      owner_task_id: TASK-009
    - path: _refs/design/visual-library/preview.schema.json
      operation: edit
      owner_task_id: TASK-009
    - path: _refs/design/visual-library/README.md
      operation: edit
      owner_task_id: TASK-009
    - path: _refs/design/visual-library/styles.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: _refs/design/visual-library/styles-expanded.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: _refs/design/visual-library/render-pattern.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: _refs/design/visual-library/render-expanded.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: _refs/design/visual-library/sample-content.json
      operation: edit
      owner_task_id: TASK-010
    - path: test/e2e/design-visual-library.test.mjs
      operation: edit
      owner_task_id: TASK-011
    - path: test/e2e/design-visual-browser.mjs
      operation: edit
      owner_task_id: TASK-011
    - path: _refs/design/visual-library/thumbnails/index.json
      operation: generate
      owner_task_id: TASK-012
    - path: _refs/design/visual-library/thumbnails
      operation: generate
      owner_task_id: TASK-012
    - path: .claude/skills
      operation: generate
      owner_task_id: TASK-013
    - path: .claude/_refs
      operation: generate
      owner_task_id: TASK-013
    - path: plugin/skills
      operation: generate
      owner_task_id: TASK-013
    - path: plugin/_refs
      operation: generate
      owner_task_id: TASK-013
    - path: codex/skills
      operation: generate
      owner_task_id: TASK-013
    - path: .cursor/rules/sdcorejs-agent.mdc
      operation: generate
      owner_task_id: TASK-013
    - path: .sdcorejs/docs/workflow/2026-12-06-visual-craft-evidence.md
      operation: create
      owner_task_id: TASK-014
    - path: _refs/shared/review-contract.mjs
      operation: verify
      owner_task_id: TASK-015
  prohibited_paths: &a2
    - _refs/shared/review-contract.mjs
    - _refs/design/visual-library/themes/**
    - _refs/design/visual-library/patterns/**
    - _refs/design/visual-library/catalog.json
    - package-lock.json
    - node_modules/**
    - .env*
    - .sdcorejs/specs/**
    - .sdcorejs/architecture/**
    - .sdcorejs/conventions/**
    - .sdcorejs/plans/**
  generated_artifacts:
    - _refs/design/visual-library/thumbnails/**
    - .claude/skills/**
    - .claude/_refs/**
    - plugin/skills/**
    - plugin/_refs/**
    - codex/skills/**
    - .cursor/rules/sdcorejs-agent.mdc
    - .claude/sdcorejs-harness.json
    - plugin/sdcorejs-harness.json
    - codex/sdcorejs-harness.json
    - .cursor/sdcorejs-harness.json
    - .github/sdcorejs-harness.json
  docs_artifacts:
    - .sdcorejs/docs/workflow/2026-12-06-visual-craft-evidence.md
    - _refs/design/visual-library/README.md
    - .sdcorejs/docs/workflow/2026-12-06-08-55-visual-craft-plan-r2.md
  dependency_changes:
    required: false
    packages: []
    approval_required: false
  package_manifest_changes:
    required: true
    files:
      - package.json
    description: Add test/e2e/visual-craft.test.mjs to the test:e2e:repository and test:e2e:uiux scripts only. No dependency, version or lockfile change.
    approval_required: true
  env_changes:
    required: false
    files: []
    approval_required: false
  migration_changes:
    required: false
    description: null
    approval_required: false
  frontend_architecture:
    required: false
    conformance_invariant_refs: []
    not_applicable_reason: Skill-pack workflow. The visual-library renderer is reference preview tooling inside this repository, not an application frontend with routes, state or services.
  agent_architecture:
    required: false
    conformance_invariant_refs: []
    not_applicable_reason: No AI-agent application runtime.
  verification_strategy:
    package_manager: npm
    package_manager_version: npm@10.9.2
    commands_planned:
      - command: npm run test:e2e:uiux
        source: package.json
        proof: Craft rule registration, aesthetic-advisory regressions, uiux evidence (AC-001, AC-002).
        availability: existing
      - command: node --test test/e2e/design-handoff-contract.test.mjs
        source: Node test runner and existing file
        proof: Design render-critique loop and unchanged gates (AC-003).
        availability: existing
      - command: node --test test/e2e/visual-craft.test.mjs
        source: planned-new by TASK-008
        proof: Probe determinism and safety, constant equality, finding mapping, review wiring (AC-008, AC-009).
        availability: planned-new
      - command: npm run test:e2e:ui-self-review
        source: package.json
        proof: ui-self-review consumers still pass after the rubric link (INV-001).
        availability: existing
      - command: npm run test:e2e:design-library
        source: package.json
        proof: Preview contract compatibility, renderer structure, tone contrast, thumbnail binding (AC-004 static, AC-005, AC-006, AC-007).
        availability: existing
      - command: npm run test:e2e:design-browser -- .sdcorejs/tmp/visual-craft-browser
        source: package.json
        proof: Computed-style probe on default previews (AC-004 browser). Requires SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH.
        availability: existing-optional
      - command: node _refs/design/visual-library/capture-thumbnails.mjs --catalog --out .sdcorejs/tmp/visual-craft-thumbnails-r1
        source: _refs/design/visual-library/thumbnails.md
        proof: Recapture all 42 default thumbnails (AC-007).
        availability: existing-optional
      - command: npm run sync:skills
        source: package.json
        proof: Regenerate mirrors (AC-010).
        availability: existing
      - command: npm run check:skills
        source: package.json
        proof: Mirrors match source (AC-010).
        availability: existing
      - command: npm run check:text-hygiene
        source: package.json
        proof: English-only and mojibake guard (INV-003).
        availability: existing
      - command: npm run check:executable-references
        source: package.json
        proof: Referenced scripts and paths resolve.
        availability: existing
      - command: npm run test:e2e:repository
        source: package.json
        proof: Repository suite green, including skill-authoring size budgets and thumbnails (AC-010).
        availability: existing
      - command: git diff --exit-code 719ee8224d8474fa62d53f884a7f9de8b262de2a -- _refs/shared/review-contract.mjs
        source: git
        proof: Review contract unchanged (AC-008, D-003).
        availability: existing
    commands_skipped:
      - candidate: npm test (adds Angular, NestJS and Next.js golden projects)
        reason: Those tracks are untouched; npm run test:e2e:repository covers every changed surface.
      - candidate: Browser probe and thumbnail capture without Playwright capability
        reason: Reported NOT RUN and wave B blocked from merge; never reported as pass.
    checks: "Run each task focused command when its task closes; wave gates: A = test:e2e:uiux, C = visual-craft + design-handoff + ui-self-review, B = design-library + browser + thumbnails; final gate = TASK-015."
    browser_capability:
      playwright_module: C:/Users/Admin/Documents/sdcorejs/portal-template/node_modules/playwright/index.mjs
      playwright_version: 1.63.0
      chromium_revision: "1243"
      chromium_cache: C:/Users/Admin/AppData/Local/ms-playwright/chromium-1243
  coverage_approach: post-hoc
  execution_policy: sequential
  parallel_candidates:
    allowed: false
    units: []
    shared_files:
      - path: package.json
        owner_task_id: TASK-008
        coordination_strategy: Single owner; script lines only.
      - path: skills/tracks/design/sdcorejs-design.md
        owner_task_id: TASK-007
        coordination_strategy: Single owner; mirrors regenerate in TASK-013.
      - path: skills/shared/workflow/review.md
        owner_task_id: TASK-006
        coordination_strategy: Single owner; mirrors regenerate in TASK-013.
      - path: _refs/design/visual-library/thumbnails/**
        owner_task_id: TASK-012
        coordination_strategy: Generated only from the final renderer; never edited by hand.
  merge_policy:
    waves:
      - id: A
        tasks:
          - TASK-001
          - TASK-002
          - TASK-003
        independently_mergeable: true
      - id: C
        tasks:
          - TASK-004
          - TASK-005
          - TASK-006
          - TASK-007
          - TASK-008
        independently_mergeable: true
        requires:
          - A
      - id: B
        tasks:
          - TASK-009
          - TASK-010
          - TASK-011
          - TASK-012
        independently_mergeable: false
        requires:
          - C
        merge_blocker: All 42 default thumbnails recaptured and test:e2e:design-library green.
  repository_plan:
    schema_version: 1
    integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
    dependency_order: *a1
    contract:
      schema_version: 1
      repositories:
        - repository_id: github.com/sdcorejs/sdcorejs-agent
          role: standalone
          module_id: null
          available: true
          writable: true
          git_root: C:/Users/Admin/Documents/sdcorejs/sdcorejs-agent
      integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      dependency_order: *a1
      gitlink_updates_in_scope: false
      steps:
        - id: TASK-001-PATH-001
          task_id: TASK-001
          action: CREATE
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/uiux/craft.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on: []
        - id: TASK-002-PATH-001
          task_id: TASK-002
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/uiux/catalog.json
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-001-PATH-001
        - id: TASK-002-PATH-002
          task_id: TASK-002
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/uiux/index.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-001-PATH-001
        - id: TASK-002-PATH-003
          task_id: TASK-002
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/uiux/visual.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-001-PATH-001
        - id: TASK-002-PATH-004
          task_id: TASK-002
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/frontend-design.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-001-PATH-001
        - id: TASK-003-PATH-001
          task_id: TASK-003
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - test/e2e/uiux-knowledge.test.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-002-PATH-001
        - id: TASK-004-PATH-001
          task_id: TASK-004
          action: CREATE
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/shared/visual-craft.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-003-PATH-001
        - id: TASK-005-PATH-001
          task_id: TASK-005
          action: CREATE
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/shared/review-visual-craft.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-001-PATH-001
            - TASK-004-PATH-001
        - id: TASK-006-PATH-001
          task_id: TASK-006
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - skills/shared/workflow/review.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-005-PATH-001
        - id: TASK-006-PATH-002
          task_id: TASK-006
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/shared/ui-self-review.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-005-PATH-001
        - id: TASK-007-PATH-001
          task_id: TASK-007
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - skills/tracks/design/sdcorejs-design.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-005-PATH-001
        - id: TASK-007-PATH-002
          task_id: TASK-007
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - test/e2e/design-handoff-contract.test.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-005-PATH-001
        - id: TASK-008-PATH-001
          task_id: TASK-008
          action: CREATE
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - test/e2e/visual-craft.test.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-004-PATH-001
            - TASK-005-PATH-001
            - TASK-006-PATH-001
        - id: TASK-008-PATH-002
          task_id: TASK-008
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - package.json
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-004-PATH-001
            - TASK-005-PATH-001
            - TASK-006-PATH-001
        - id: TASK-009-PATH-001
          task_id: TASK-009
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/library.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-008-PATH-001
        - id: TASK-009-PATH-002
          task_id: TASK-009
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/preview.schema.json
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-008-PATH-001
        - id: TASK-009-PATH-003
          task_id: TASK-009
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/README.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-008-PATH-001
        - id: TASK-010-PATH-001
          task_id: TASK-010
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/styles.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-009-PATH-001
        - id: TASK-010-PATH-002
          task_id: TASK-010
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/styles-expanded.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-009-PATH-001
        - id: TASK-010-PATH-003
          task_id: TASK-010
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/render-pattern.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-009-PATH-001
        - id: TASK-010-PATH-004
          task_id: TASK-010
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/render-expanded.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-009-PATH-001
        - id: TASK-010-PATH-005
          task_id: TASK-010
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/sample-content.json
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-009-PATH-001
        - id: TASK-011-PATH-001
          task_id: TASK-011
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - test/e2e/design-visual-library.test.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-010-PATH-001
        - id: TASK-011-PATH-002
          task_id: TASK-011
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - test/e2e/design-visual-browser.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-010-PATH-001
        - id: TASK-012-PATH-001
          task_id: TASK-012
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/thumbnails/**
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-011-PATH-001
        - id: TASK-012-PATH-002
          task_id: TASK-012
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/design/visual-library/thumbnails/**
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-011-PATH-001
        - id: TASK-013-PATH-001
          task_id: TASK-013
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths: &a3
            - .claude/skills/**
            - .claude/_refs/**
            - plugin/skills/**
            - plugin/_refs/**
            - codex/skills/**
            - .cursor/rules/sdcorejs-agent.mdc
            - .claude/sdcorejs-harness.json
            - plugin/sdcorejs-harness.json
            - codex/sdcorejs-harness.json
            - .cursor/sdcorejs-harness.json
            - .github/sdcorejs-harness.json
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-012-PATH-001
        - id: TASK-013-PATH-002
          task_id: TASK-013
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths: *a3
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-012-PATH-001
        - id: TASK-013-PATH-003
          task_id: TASK-013
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths: *a3
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-012-PATH-001
        - id: TASK-013-PATH-004
          task_id: TASK-013
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths: *a3
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-012-PATH-001
        - id: TASK-013-PATH-005
          task_id: TASK-013
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths: *a3
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-012-PATH-001
        - id: TASK-013-PATH-006
          task_id: TASK-013
          action: EDIT
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths: *a3
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-012-PATH-001
        - id: TASK-014-PATH-001
          task_id: TASK-014
          action: CREATE
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - .sdcorejs/docs/workflow/2026-12-06-visual-craft-evidence.md
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-013-PATH-001
        - id: TASK-015-PATH-001
          task_id: TASK-015
          action: VERIFY
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          git_roots:
            - github.com/sdcorejs/sdcorejs-agent
          allowed_paths:
            - _refs/shared/review-contract.mjs
          prohibited_paths: *a2
          semantic_scope: repository
          depends_on:
            - TASK-014-PATH-001
  finish_tail:
    docs_before_final_branch_ready: true
    verify_before_done: true
    branch_ready_final_gate: true
    no_writes_after_branch_ready: true
  approval:
    approved: false
    approved_at: null
  execution_ready: false
  change_control:
    revision: 2
    supersedes: .sdcorejs/plans/workflow/2026-12-06-08-55-visual-craft.md
    change_reason: "Mechanical correction found by prepareExecution: every mutable repository step now carries the full plan-level prohibited_paths, and the thumbnail and mirror steps use EDIT (GENERATE does not authorize writes) restricted to the approved thumbnail and mirror globs. Tasks, paths, acceptance mapping and scope are unchanged."
```
