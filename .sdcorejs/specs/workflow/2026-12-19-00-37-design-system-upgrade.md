---
acceptance_criteria_count: 24
approval_source: explicit-user-choice
approved_at: 2026-12-18T17:43:12.000Z
approved_by: null
approved_spec_hash: sha256:v1:e0b8853d917a43b79c2ff7035f4d3eed229af599553d49331a28ce104818387e
architecture_gate:
  bypass: null
  rationale: Public schemas for theme v2, block and template composition, design.json and DTCG export and finding contract v2 change; four independent authors must share tokens, blocks and charts; the foundation must freeze before fan-out.
  required: true
  signals:
    - conflicting-independent-unit-decisions
    - integration-owner-dependency-direction
    - public-api-contract
  status: required
  valid: true
artifact_id: spec-design-system-upgrade-20261219-r1
artifact_kind: spec
change_control:
  change_reason: null
  revision: 1
  supersedes: null
change_ref: design-system-upgrade-20261219
commit_policy: with-change
contract_id: design-system-upgrade-20261219
description: Token-first design templates for ops portals, dashboards and landing pages, multi-theme advisor with editable handoff, and an evidence-based design review rubric with benchmark.
document_review_performed: false
execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
instruction_reference: User selected option 1 'Duyệt' (Approve) in the spec approval question on 2026-12-19 after the chat summary of this draft.
manual_criteria_count: 2
name: design-system-upgrade
owner: sdcorejs-spec
owner_module_id: null
owner_repository_id: github.com/sdcorejs/sdcorejs-agent
owner_repository_role: standalone
parent_references: []
parent_repository_id: null
profile_confidence: high
redaction_applied: true
repository_relative_path: .sdcorejs/specs/workflow/2026-12-19-00-37-design-system-upgrade.md
requirement_id: design-system-upgrade
schema_version: 1
sourceDraftPath: .sdcorejs/docs/workflow/2026-12-19-00-37-design-system-upgrade-spec.md
source_plan: none
source_revision: 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88
source_spec: none
stack_profile: markdown-skill-pack
supersedes: null
target_root_kind: sdcorejs-agent-authoring-repo
track: workflow
approval_hash: sha256:v1:e0b8853d917a43b79c2ff7035f4d3eed229af599553d49331a28ce104818387e
---
# Comprehensive sdcorejs-design upgrade: templates, themes and design review - Approved Spec

> Immutable contract authorized by the recorded approval source. Delegated authority does not mean the user reviewed this document. Re-author through `sdcorejs-spec` if the contract changes.

## Approved contract

`draft` · revision 1 · 24 AC (2 manual) · architecture required · track `workflow`

**Summary**

- **Goal:** End user mô tả nhu cầu nghiệp vụ, nhận 2–3 phương án thiết kế khác biệt thật kèm preview, đổi theme trên cùng layout và dữ liệu, chọn phương án, nhận gói thiết kế chỉnh sửa được để bàn giao FE, và được review chất lượng bằng bằng chứng.
- **Scope:** `_refs/design/**` (visual library, uiux), `_refs/shared/review-*` + `review-contract.mjs` + `visual-craft.mjs`, router `sdcorejs-design` và `sdcorejs-review`, benchmark trong `authoring/evals/`, test e2e, tài liệu bằng chứng trong `.sdcorejs/docs/workflow/`.
- **Files:** khoảng 25 file tạo mới (module, schema, block, template, content pack, theme, benchmark, test) và khoảng 30 file sửa; mirror sinh lại bằng `npm run sync:skills`.
- **Acceptance:** 24 AC, trong đó 2 manual (review độc lập; bàn giao GitHub/PR).
- **Non-goals:** sinh code Angular/Next.js production, Figma, chạy benchmark bằng model thật mặc định, skill mới, font/ảnh qua mạng.
- **Risks:** phạm vi rất lớn, router design giới hạn 8 KiB, tương thích ngược của preview và finding contract, độ "khác biệt" của theme khó đo, thời gian CI của test trình duyệt.

## Problem & Goals

Khảo sát ngày 2026-12-18/19 trên `feat/design-system-upgrade` (merge `35917d36` với main `a41368c1`) cho thấy:

- **Templates:** visual library có 22 họ pattern, 42 variant. Thiếu approval, task management, calendar, notification center, audit history, các họ dashboard có biểu đồ, các trang landing corporate/agency/e-commerce/campaign/lead-gen, và section ghép được. Nội dung mẫu chỉ có "service requests".
- **Theme:** 6 theme, chỉ khác màu và một font. Type scale, spacing, radius, elevation và chart palette đều hard-code. Không so sánh hay đổi được theme trên cùng layout. Brand chỉ override được mã hex.
- **Advisor và bàn giao:** chọn theo job/surface, không nhận mô tả tự nhiên, option chỉ khác layout, luôn gợi ý option đầu. Bàn giao chỉ có HTML tĩnh, chưa export token, mapping component chỉ là "candidate".
- **Review:** rubric craft 16 điểm cần DOM sống. Chưa có dimension cho dataviz/IA, conversion, feasibility, responsive 3 viewport. Finding không có trạng thái verified/unverified. `repository_id` bắt buộc nên không review được thiết kế end user gửi. Craft score nhận số tự khai không cần capture.
- **Benchmark:** 18 frame, một model, không chạy trong CI, không có metric phát hiện/bỏ sót/cảnh báo sai, không chứng minh được cải thiện.

**Mục tiêu.** End user yêu cầu giao diện theo nhu cầu nghiệp vụ và:
- được tư vấn 2–3 phương án thật sự khác biệt;
- xem preview và chọn theme;
- nhận thiết kế triển khai được;
- được đánh giá chất lượng bằng bằng chứng cụ thể.

Năng lực review dùng chung cho thiết kế nội bộ và thiết kế end user cung cấp.

**Thành công khi:**
- mọi nhu cầu đã chốt có template dùng được;
- catalog, selector, renderer, gallery, thumbnail và editable preview đồng bộ;
- render kiểm chứng ở desktop, tablet và mobile;
- benchmark review đo được trước và sau, chạy trong CI.

## Requirements

- R-001 - Theme token v2: typography (font stack hệ thống, type scale, weight, line-height), spacing scale và density, radius, elevation, border, color roles (light/dark, status, focus), chart palette (categorical, sequential, diverging). Theme v1 hiện có vẫn hợp lệ qua lớp nâng cấp mặc định. Nguồn: explicit-user. Owner: `github.com/sdcorejs/sdcorejs-agent`.
- R-002 - Theme catalog có 9 hướng: enterprise, minimal, modern-saas, premium, editorial, creative, dark, high-contrast, data-dense. Các theme khác nhau đo được ở nhiều nhóm token và đạt chuẩn contrast. 6 theme cũ giữ nguyên.
- R-003 - Brand customization:
  - tạo theme từ màu brand, font stack và một số thuộc tính tuỳ chọn;
  - nhập token dự án (W3C DTCG JSON hoặc CSS variables);
  - tự điều chỉnh để đạt contrast và báo từng điều chỉnh;
  - từ chối giá trị không hợp lệ.
- R-004 - Đổi theme trên cùng layout và dữ liệu: preview có bộ chuyển theme chạy offline; gallery có chế độ so sánh theme.
- R-005 - Hệ block ghép được, phân biệt rõ 4 loại: template (bố cục trang), layout variant, component/block (section), theme. Template chỉ tham chiếu block có trong catalog.
- R-006 - Chart primitives bằng SVG inline tất định, không thêm dependency:
  - loại chart: KPI với sparkline, trend line/area, comparison bar (gồm grouped), distribution (histogram, stacked bar/donut), funnel, bảng drill-down;
  - có text thay thế;
  - dùng chart palette của theme.
- R-007 - Templates Ops Portal:
  - **Template mới:** approval inbox và decision, workflow timeline, task management, calendar/scheduling (month/week/agenda), notification center, audit history, roles & permissions.
  - **Nâng cấp:** work queue và kanban (WIP, swimlane tĩnh).
  - **State mới:** validation, saving, read-only, conflict, stale, bulk select.
  - **Content pack:** CRM, ERP, HRM, Sales, Inventory.
- R-008 - Dashboard templates cho 9 loại: executive, analytics, operations, sales, finance, inventory, customer, project, performance.
  - Mỗi dashboard có KPI, trend, comparison, distribution, vùng "cần chú ý" kèm hành động tiếp theo, funnel khi phù hợp, drill-down, filter và date range.
  - Dựng từ vài layout dashboard kết hợp content pack, không làm 9 renderer riêng.
- R-009 - Website landing:
  - **Thư viện section:** hero variants, logo cloud, feature grid, feature split, stats, testimonials, pricing, comparison, FAQ, CTA band, contact/lead form, footer, product gallery, case study grid, process, team.
  - **9 trang hoàn chỉnh** ghép từ section: SaaS, product, corporate, agency, service, e-commerce, portfolio, campaign, lead generation.
  - Các pattern `web-*` hiện có vẫn hoạt động.
- R-010 - Advisor:
  - Skill hướng dẫn agent rút intent có cấu trúc từ mô tả tự nhiên: surface, domain, jobs, data shape, audience, tone, density, brand.
  - `recommendDesignOptions(intent)` trả 2–3 phương án khác biệt có kiểm tra độ khác biệt. Mỗi phương án có ưu/nhược điểm, best_when, tradeoff, preview và thumbnail. Hàm đưa ra đề xuất mặc định kèm lý do.
  - Intent thiếu dữ liệu thì trả về danh sách câu hỏi cần làm rõ thay cho phương án.
- R-011 - Gói bàn giao editable khi chọn phương án:
  - Gồm `design.json` (composition, content, theme ref, overrides), `tokens.json` (W3C DTCG), `tokens.css`, preview HTML tự chứa sinh lại từ `design.json`, component map (block → component Core UI Angular theo blueprint, hoặc phần tử HTML cho Next.js thuần) và danh sách state.
  - Gói được design-handoff contract hiện có chấp nhận.
- R-012 - Catalog, selector, renderer, gallery, thumbnail và editable preview đồng bộ từ một nguồn catalog. Gallery lọc được theo surface, domain, theme và state.
- R-013 - Kiểm chứng render thực tế ở 1440, 768 và 390 px cho mọi template và mọi state liên quan.
- R-014 - Craft rules theo surface:
  - ops và dashboard giữ rule chặt;
  - landing được dùng phần biểu cảm mà theme khai báo (gradient, nhiều accent, hero căn giữa);
  - contrast và accessibility bắt buộc ở mọi surface.
- R-015 - Rubric review v2 dùng chung cho thiết kế nội bộ và thiết kế end user cung cấp (HTML, frame/screenshot, app đang chạy).
  - **9 dimension:** task completion/usability; hierarchy/typography/spacing/alignment; consistency/design-system compliance; dataviz & information architecture; accessibility; responsive; interaction; conversion UX (landing); implementation feasibility.
  - **Cách chấm:** profile theo surface, mỗi dimension có mốc điểm. Tách lỗi khách quan khỏi sở thích thẩm mỹ. Dimension chưa kiểm chứng là `NOT RUN` và không được chấm đạt.
- R-016 - Finding contract v2 (bổ sung, không phá vỡ):
  - mỗi UI finding có evidence (tham chiếu capture/frame, viewport, state), severity, impact, đề xuất sửa, bước kiểm chứng lại, classification và verification status;
  - thiết kế bên ngoài dùng định danh `subject` thay cho repository;
  - output review cũ vẫn hợp lệ.
- R-017 - Benchmark design review:
  - **Corpus:** thiết kế tốt, thiết kế có lỗi chủ đích (nhãn ground truth), thiết kế thiếu bằng chứng.
  - **Runner tất định** đo detection, miss, false positive và độ đúng với ca thiếu bằng chứng, so baseline với hiện tại; chạy trong CI.
  - **Harness live** bằng model thật tách riêng, mặc định `NOT RUN`.
- R-018 - Coverage matrix trước và sau nâng cấp, lưu bền vững.
- R-019 - Hai reviewer độc lập với tác giả: UX và Visual/A11y. Mỗi người tự đánh giá trước khi xem kết quả của người kia. Integration owner tổng hợp, xử lý bất đồng, điều phối sửa và review lại.
- R-020 - Ràng buộc repository:
  - source chỉ tiếng Anh, không skill mới, router `sdcorejs-design` tối đa 8 KiB;
  - mirror đồng bộ, không thêm runtime dependency, tương thích ngược;
  - chạy đầy đủ test, validation và CI.
- R-021 - Bàn giao:
  - GitHub epic và issue theo workstream, có AC kiểm chứng được;
  - commit theo phase trên một nhánh, một PR cuối (chỉ push khi user đồng ý);
  - evidence doc, gallery, screenshots, ghi rõ fixture, mock, giới hạn và phần chưa kiểm chứng.

## Decisions

- D-001 - **Hướng kiến trúc:** token-first, ghép block (lựa chọn 1). Nguồn: explicit-user 2026-12-19. Lý do: chỉ hướng này cho theme khác biệt thật và mở rộng coverage không nhân bản renderer.
- D-002 - **Định dạng editable cho FE:** HTML tự chứa, `design.json`, token W3C DTCG, CSS variables và component map. Nguồn: explicit-user. Lý do: sinh lại được, offline, không thêm dependency. Figma và canvas để sau.
- D-003 - **Craft rules theo surface:** ops và dashboard chặt; landing cho phép phần biểu cảm theme khai báo qua cờ `expressiveness`; contrast và a11y áp mọi nơi. Nguồn: explicit-user.
- D-004 - **Bàn giao:** một nhánh `feat/design-system-upgrade`, commit đã kiểm chứng theo phase, một PR cuối gồm cả visual-craft. Push và PR chỉ khi user đồng ý. Nguồn: explicit-user.
- D-005 - **Benchmark:** tất định trong CI. Chạy model thật là tuỳ chọn, cần cho phép riêng, kết quả báo cáo riêng. Nguồn: explicit-user.
- D-006 - **Coverage:** TDD cho module logic (token, contrast, derive theme, advisor và độ khác biệt, hình học chart, finding contract, scorer benchmark). Post-hoc cho template, content và render trình duyệt. Nguồn: defaulted, đã nêu với user.
- D-007 - **Font:** chỉ font stack hệ thống, không tải qua mạng. Theme khác nhau bằng stack, scale, weight và tracking. Nguồn: defaulted.
- D-008 - **Skill:** không tạo skill mới. Mở rộng refs của `sdcorejs-design` và `sdcorejs-review`; router design tối đa 8 KiB, chi tiết đặt trong refs. Nguồn: authoritative-contract (AGENTS.md rule 12, test router budget).
- D-009 - **Dashboard:** 9 loại dựng từ 3–4 layout dashboard kết hợp content pack theo domain, không làm 9 renderer riêng. Nguồn: defaulted.
- D-010 - **Content pack:** CRM, ERP, HRM, Sales, Inventory với dữ liệu hư cấu, tiếng Anh, nhất quán giữa các màn hình. Nguồn: explicit-user (goal) + defaulted (dữ liệu hư cấu).
- D-011 - **Advisor tất định:** agent rút intent theo quy tắc trong ref; code xếp hạng tất định, không gọi model. Độ khác biệt đo bằng họ layout hoặc khoảng cách token theme. Nguồn: defaulted.
- D-012 - **GitHub Issues:** 1 epic và 6 issue theo workstream (Ops, Dashboard, Landing, Theme/tokens, Review rubric/contract, Benchmark) trên `sdcorejs/sdcorejs-agent`, tạo sau khi spec được duyệt. Nguồn: explicit-user (goal).

## Assumptions

- A-001 - **Browser cục bộ:** Playwright và Chromium có sẵn qua `SDCOREJS_PLAYWRIGHT_MODULE` và `SDCOREJS_CHROMIUM_PATH`, nên kiểm chứng trình duyệt trên Windows chạy được.
  - Nguồn: inferred · độ tin: high (đã chụp 43 thumbnail ngày 2026-12-19).
  - Nếu sai: browser evidence chuyển `NOT RUN`.
  - Kiểm chứng: chạy `design-visual-browser.mjs` · owner: integration owner.
- A-002 - **Tên component Core UI:** lấy theo `sdcorejs-blueprint@470802f4` (`angular/ui-patterns.md`) và chỉ là mapping candidate có nguồn.
  - Nguồn: inferred · độ tin: medium.
  - Nếu sai: mapping lệch thư viện thực tế.
  - Kiểm chứng: đối chiếu blueprint commit cố định · owner: Ops author.
- A-003 - **CI chạy Linux** nên các lỗi môi trường Windows (symlink, path dài, tar, Python, CRLF) không xuất hiện.
  - Nguồn: inferred · độ tin: high.
  - Nếu sai: CI đỏ không do thay đổi này.
  - Kiểm chứng: kết quả CI của PR · owner: integration owner.
- A-004 - **Đo benchmark tất định:** chỉ đo được detector tất định (probe, contrast, cấu trúc DOM, finding contract). Chất lượng phán đoán của reviewer model chỉ đo được ở harness live.
  - Nguồn: inferred · độ tin: high.
  - Nếu sai: kết luận benchmark bị thổi phồng.
  - Kiểm chứng: báo cáo tách lớp tất định và lớp live · owner: Review author.

## Architecture gate classification

- **Status:** required.
- **Signals:** `public-api-contract`, `conflicting-independent-unit-decisions`, `integration-owner-dependency-direction`.
- **Rationale:**
  - Thay đổi schema công khai: theme v2, block/template composition, `design.json`/DTCG export, finding contract v2.
  - Bốn tác giả độc lập (Ops, Dashboard, Landing, Theme) phải dùng chung token, block và chart primitive.
  - Nền tảng phải đóng băng trước khi fan-out.

## Non-goals

- Không sinh hay sửa code production Angular/Next.js. Executor hiện có vẫn sở hữu việc này.
- Không tích hợp Figma hoặc canvas Claude Design trong lần này.
- Không chạy benchmark bằng model thật mặc định, không tuyên bố chất lượng phán đoán model khi chưa chạy live.
- Không tạo skill mới, không mở rộng sang production ADLC.
- Không tải font, ảnh hay script qua mạng trong preview.
- Không làm hành vi runtime thật như kéo thả kanban, đặt lịch thật hay gửi form thật; preview chỉ mô phỏng trạng thái.
- Không đưa nội dung tiếng Việt vào source; bản địa hoá lúc chạy.

## Architecture

**Lớp của visual library, từ dưới lên:**
1. **Token** (`tokens.mjs` + theme schema v2): resolve, upgrade v1→v2, derive từ brand, import DTCG/CSS, export DTCG/CSS, kiểm contrast, đo khoảng cách theme.
2. **Primitive và chart** (`charts.mjs`): SVG tất định, có text thay thế.
3. **Block:** section/region tái dùng, có slot nội dung và danh sách state.
4. **Template:** composition các block theo layout variant, gắn surface (ops, dashboard, web) và job.
5. **Content pack:** dữ liệu domain gắn vào template.
6. **Renderer:** sinh HTML tự chứa, CSP hash, theme switcher offline.
7. **Advisor** (`advisor.mjs`): intent → 2–3 option khác biệt.
8. **Handoff package** (`handoff-package.mjs`): `design.json`, tokens, preview, component map.
9. **Gallery và thumbnail:** lọc theo surface, domain, theme, state.

Pattern `op-*`/`web-*` cũ được giữ, đăng ký là template trong cùng catalog để selector, gallery và thumbnail đọc một nguồn.

**Review:**
- `review-design-rubric.md` định nghĩa 9 dimension, profile surface và mốc điểm.
- `visual-craft.mjs` thêm profile surface và provenance capture; thiếu capture thì `NOT RUN`.
- `review-contract.mjs` thêm finding v2 bổ sung; đường v1 giữ nguyên.
- Benchmark nằm trong `authoring/evals/design-review-benchmark/` với runner tất định và một test CI.

**Router:** `sdcorejs-design` và `sdcorejs-review` chỉ thêm câu dẫn tới refs.

**Tác giả:** Ops, Dashboard, Landing và Theme chỉ ghi vào thư mục block/template/content/theme của mình sau khi nền tảng (token, block schema, chart, renderer) được đóng băng.

## Stack profile and technology assumptions

- **Track:** workflow
- **Stack profile:** markdown-skill-pack (Node.js ESM, `node --test`, npm theo `package-lock.json`)
- **Profile evidence:** `package.json` scripts `sync:skills`, `check:skills`, `test:e2e:repository`; mirror `.claude/`, `plugin/`, `codex/`, `.cursor/`.
- **Technology assumptions:**
  - Không dependency mới.
  - Playwright/Chromium cục bộ qua biến môi trường cho kiểm chứng trình duyệt (A-001).
  - Script trong `package.json` chỉ thêm entry test và benchmark, không thêm dependency.

## File structure

- `_refs/design/visual-library/` — tạo `tokens.mjs`, `theme.schema.json`, `charts.mjs`, `blocks/`, `templates/`, `content-packs/`, `advisor.mjs`, `handoff-package.mjs`; sửa `library.mjs`, `render-pattern.mjs`, `render-expanded.mjs`, `styles*.mjs`, `interaction.mjs`, `gallery.mjs`, `catalog.json`, `capture-thumbnails.mjs`, `thumbnails.mjs`, `themes/*.json`, `README.md`, `thumbnails.md`.
- `_refs/design/uiux/` — sửa `charts.md`, `public-web.md`, `craft.md`, `catalog.json`, `index.md`; có thể tạo `dashboards.md`.
- `_refs/design/frontend-design.md` — advisor, theme, handoff package.
- `_refs/shared/review-design-rubric.md` — tạo mới, rubric v2.
- Sửa thêm trong `_refs/shared/`: `review-contract.mjs`, `visual-craft.mjs`, `review-design.md`, `review-visual-craft.md`, `review-workflow.md`, `design-handoff.mjs`.
- Skill: `skills/tracks/design/sdcorejs-design.md`, `skills/shared/workflow/review.md` (chỉ câu dẫn).
- `authoring/evals/design-review-benchmark/` — corpus, nhãn, runner, báo cáo baseline/current.
- `test/e2e/` — test mới cho token, chart, block/template, advisor, handoff package, rubric/contract v2, benchmark; mở rộng `design-visual-browser.mjs`.
- `package.json` — thêm entry test và script benchmark (không dependency).
- `.sdcorejs/docs/workflow/` — coverage matrix, evidence doc; ảnh chụp cục bộ trong `.sdcorejs/tmp/` (gitignored).
- Mirror sinh lại.

## Acceptance criteria

| ID | Criterion | Verification |
|---|---|---|
| AC-001 | Theme v2 schema bắt buộc đủ nhóm: typography (stack, scale ≥ 6 bậc, weight, line-height), spacing + density, radius, elevation, color roles light/dark/status/focus, chart palette (categorical ≥ 6, sequential, diverging). Theme v1 nâng cấp mặc định vẫn render | automated: schema/unit test |
| AC-002 | 9 theme hướng có mặt. Mỗi cặp khác nhau ở ≥ 4/8 nhóm token theo `themeDistance`. Mọi cặp text/nền, status và nhãn chart đạt ≥ 4.5:1; high-contrast đạt ≥ 7:1. Theme dark có badge/status tối phù hợp | automated: unit test |
| AC-003 | `deriveTheme` từ brand cho theme v2 hợp lệ, tự chỉnh contrast và liệt kê điều chỉnh. Import DTCG/CSS variables map token đã biết, báo token lạ, từ chối giá trị sai | automated: TDD unit test |
| AC-004 | Cùng `design.json` render dưới hai theme bất kỳ cho cùng text và cấu trúc vùng nhưng style khác. Preview có theme switcher offline; gallery có chế độ so sánh theme | automated: unit + browser test |
| AC-005 | Catalog phân biệt template / layout variant / block / theme. Mọi template chỉ tham chiếu block tồn tại | automated: schema test |
| AC-006 | Mỗi loại chart sinh SVG tất định có `role="img"`, title, description và bảng dữ liệu thay thế. Hình học tỉ lệ đúng giá trị; dùng chart palette của theme; màu không là kênh duy nhất | automated: TDD unit test |
| AC-007 | Template Ops cho approval, workflow timeline, task management, work queue, calendar (month/week/agenda), notifications, audit history, roles & permissions, kanban. Mỗi template render data và các state liên quan, gồm validation/saving/read-only/conflict/stale/bulk khi áp dụng | automated: library + browser test |
| AC-008 | 5 content pack (CRM, ERP, HRM, Sales, Inventory), mỗi pack ≥ 4 màn hình gắn template. Không placeholder; mã bản ghi và tên nhất quán giữa các màn | automated: content test |
| AC-009 | 9 loại dashboard, mỗi loại có KPI (giá trị, kỳ, so sánh), trend, comparison, distribution, vùng cần chú ý có hành động tiếp theo, filter/date range và drill-down tới chi tiết; funnel cho sales/customer. Chart có nhãn, đơn vị, kỳ, baseline | automated: library + rubric check |
| AC-010 | Thư viện landing ≥ 14 section và 9 trang ghép chỉ từ section. Mỗi trang có một CTA chính trong màn đầu ở 1440 và 390 cùng một CTA lặp lại. Có pricing, testimonials, FAQ, contact | automated: library + browser test |
| AC-011 | Advisor với ≥ 12 brief mẫu trả 2–3 option, từng cặp khác họ layout hoặc khoảng cách theme ≥ 4 nhóm. Mỗi option có ưu/nhược, best_when, tradeoff, preview; có đề xuất kèm lý do. Cùng input cho cùng output. Brief thiếu dữ liệu trả câu hỏi làm rõ | automated: TDD unit test |
| AC-012 | Gói bàn giao có `design.json`, `tokens.json` (DTCG hợp lệ), `tokens.css`, preview HTML, component map, danh sách state. Sửa `design.json` rồi sinh lại thì HTML và hash đổi tương ứng. Validator design-handoff hiện có chấp nhận gói | automated: unit test |
| AC-013 | Mọi template × variant trong catalog có renderer, mục gallery và thumbnail ở revision hiện tại. Gallery lọc theo surface/domain/theme/state hoạt động | automated: consistency + thumbnail test |
| AC-014 | Mọi template render ở 1440/768/390: không tràn ngang, không chữ bị cắt, không page error, không request mạng; mọi state khai báo đều render; ảnh chụp lưu làm bằng chứng | automated: browser test |
| AC-015 | Theme mặc định của mỗi surface đạt điểm tối đa ở mọi dimension đo được của craft profile tương ứng; landing dùng theme expressive vẫn đạt profile landing | automated: browser craft probe |
| AC-016 | Craft rules và rubric ghi profile theo surface. Trope ops/dashboard vẫn bị từ chối. Biểu cảm trên landing chỉ được khi theme khai báo. Contrast và a11y không nới ở đâu | automated: unit + doc test |
| AC-017 | Rubric v2 có đủ 9 dimension: tiêu chí, yêu cầu bằng chứng, mốc 0–2, profile surface, tách khách quan/thẩm mỹ. Hàm chấm trả `not-verified` khi dimension bắt buộc `NOT RUN`. Craft score đòi provenance capture | automated: TDD unit test |
| AC-018 | Finding v2 thiếu evidence ref/viewport/state, severity, impact, fix, re-verify, classification hoặc verification status bị từ chối. Subject bên ngoài không có repository được chấp nhận. Fixture review v1 hiện có vẫn hợp lệ | automated: TDD unit test |
| AC-019 | Corpus ≥ 30 ca: ≥ 8 sạch; ≥ 16 lỗi chủ đích, nhãn trải ≥ 8 dimension và cả 3 surface; ≥ 6 thiếu bằng chứng. Runner xuất recall, miss, false positive, độ đúng ca thiếu bằng chứng cho baseline `35917d36` và hiện tại. Hiện tại ≥ baseline về recall, không tăng false positive. Recall ≥ 0.9 trên nhãn có detector tất định; false positive trên ca sạch = 0. Chạy trong CI | automated: benchmark test |
| AC-020 | Coverage matrix trước/sau cho từng nhu cầu kèm trạng thái và liên kết template | automated: doc test kiểm mọi nhu cầu có dòng |
| AC-021 | Báo cáo review độc lập UX và Visual/A11y, đánh giá mù trước. Findings được phân loại, sửa, review lại; không còn finding blocking mở | manual: integration owner ghi bằng chứng |
| AC-022 | `check:skills`, text hygiene, executable references và `test:e2e` (Linux CI) pass. Router design ≤ 8 KiB. Không dependency mới trong `package.json`/lockfile. Không thư mục skill mới | automated: CI + check |
| AC-023 | Epic và issue GitHub có AC được tạo và liên kết. PR cuối có checklist AC. Evidence doc ghi fixture, mock, giới hạn và phần chưa kiểm chứng | manual: integration owner |
| AC-024 | 22 pattern/42 variant cũ, 12 example, các test selection/handoff hiện có vẫn pass; input preview cũ render được | automated: test hiện có |

## Risks & mitigations

- **Risk:** phạm vi quá lớn cho một vòng. → **Mitigation:** chia phase (nền tảng → fan-out 4 tác giả → advisor/handoff → review/benchmark → review độc lập), mỗi phase commit đã kiểm chứng, tối đa 3 vòng sửa mỗi unit.
- **Risk:** router `sdcorejs-design` vượt 8 KiB. → **Mitigation:** chỉ thêm câu dẫn, chi tiết đặt ở refs; test budget giữ nguyên.
- **Risk:** đổi renderer làm hỏng preview, selection hoặc handoff cũ. → **Mitigation:** AC-024, tương thích ngược qua lớp upgrade, test hiện có chạy mỗi phase.
- **Risk:** "khác biệt thật" của theme mang tính chủ quan. → **Mitigation:** đo bằng `themeDistance`, cộng review độc lập Visual/A11y.
- **Risk:** test trình duyệt kéo dài CI hoặc không chạy được. → **Mitigation:** test trình duyệt báo `NOT RUN` khi thiếu browser; phần tất định vẫn chạy trong CI; ảnh chụp cục bộ làm bằng chứng.
- **Risk:** benchmark tất định bị hiểu nhầm là chất lượng reviewer model. → **Mitigation:** báo cáo tách lớp tất định và live (A-004); live mặc định `NOT RUN`.
- **Risk:** blueprint không có chuẩn cho dashboard/landing/theme. → **Mitigation:** ghi nguồn là library nội bộ và uiux rules; mapping Core UI chỉ là candidate có nguồn.

## Out of scope (deferred)

- Xuất Figma hoặc canvas Claude Design — hoãn tới khi MCP Figma được xác thực hoặc user yêu cầu.
- Benchmark live bằng model thật — hoãn tới khi user cho phép chi phí riêng.
- Sinh code FE từ gói bàn giao — hoãn tới plan riêng của executor Angular/Next.js.
- Font thương hiệu tải từ mạng — hoãn tới khi có font bundle có giấy phép.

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
        statement: Theme tokens v2 cover typography, spacing and density, radius, elevation, border, light and dark color roles with status and focus, and chart palettes; v1 themes upgrade with defaults.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-002
        type: requirement
        statement: The theme catalog ships enterprise, minimal, modern-saas, premium, editorial, creative, dark, high-contrast and data-dense directions that differ measurably and meet contrast; the six legacy themes remain.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-003
        type: requirement
        statement: Brand customization derives a theme from brand inputs, imports DTCG JSON or CSS variables, adjusts for contrast with a report and rejects invalid values.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-004
        type: requirement
        statement: The same layout and content re-render under any theme, with an offline theme switcher in previews and a theme comparison in the gallery.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-005
        type: requirement
        statement: A composable block system distinguishes template, layout variant, block and theme, and templates reference only catalogued blocks.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-006
        type: requirement
        statement: Deterministic dependency-free inline SVG chart primitives cover KPI sparkline, trend, comparison, distribution, funnel and drill-down table with text alternatives and theme chart palettes.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-007
        type: requirement
        statement: Ops portal templates add approval, workflow timeline, task management, calendar, notifications, audit history and roles and permissions, upgrade work queue and kanban, add operational states and ship CRM, ERP, HRM, Sales and Inventory content packs.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-008
        type: requirement
        statement: Executive, analytics, operations, sales, finance, inventory, customer, project and performance dashboards show KPI, trend, comparison, distribution, attention with next action, funnel where relevant, drill-down and filters.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-009
        type: requirement
        statement: A landing section library and nine full pages for SaaS, product, corporate, agency, service, e-commerce, portfolio, campaign and lead generation are composed from sections while legacy web patterns keep working.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-010
        type: requirement
        statement: An advisor turns a structured intent from a natural-language brief into two or three distinct options with trade-offs, previews and a reasoned default, or asks clarifying questions when the intent is insufficient.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-011
        type: requirement
        statement: A selected option produces an editable handoff package of design.json, DTCG tokens, CSS variables, regenerable preview HTML, component map and state list accepted by the design handoff contract.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-012
        type: requirement
        statement: Catalog, selector, renderer, gallery, thumbnails and editable previews stay synchronized from one catalog source with gallery filters.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-013
        type: requirement
        statement: Every template renders verifiably at 1440, 768 and 390 pixels in all relevant states.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-014
        type: requirement
        statement: Craft rules apply per surface, strict on ops and dashboards, theme-declared expressiveness on landing, with contrast and accessibility everywhere.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-015
        type: requirement
        statement: A reusable review rubric v2 scores nine dimensions per surface profile for internal and supplied designs, separates objective defects from taste and never passes unverified dimensions.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-016
        type: requirement
        statement: An additive finding contract v2 requires evidence reference, viewport, state, severity, impact, fix, re-verification, classification and verification status, accepts external subjects and keeps v1 outputs valid.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-017
        type: requirement
        statement: A design review benchmark of clean, seeded-defect and insufficient-evidence designs measures detection, misses, false positives and insufficient-evidence accuracy for baseline and current in CI, with an optional live harness.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-018
        type: requirement
        statement: A durable coverage matrix records each need before and after the upgrade.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-019
        type: requirement
        statement: Independent UX and visual accessibility reviewers assess blind first, and the integration owner consolidates, repairs and re-reviews.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-020
        type: requirement
        statement: English-only source, no new skills, a design router within 8 KiB, synchronized mirrors, no new runtime dependency, backward compatibility and full validation hold.
        source: authoritative-contract
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-021
        type: requirement
        statement: Delivery includes a GitHub epic and workstream issues, per-phase commits on one branch, one final pull request after user consent and a durable evidence document with limitations.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: AC-001
        type: acceptance-criterion
        statement: The theme v2 schema requires every token group and v1 themes still render.
        behavior: Schema validation runs on every theme and on upgraded v1 themes.
        expected_result: Missing groups are rejected and upgraded legacy themes render.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-001]
        task_refs: []
      - id: AC-002
        type: acceptance-criterion
        statement: Nine directional themes differ measurably and meet contrast.
        behavior: themeDistance and contrast checks run over every theme pair and role pair.
        expected_result: Each pair differs in at least four of eight groups, text pairs reach 4.5 to 1 and high-contrast reaches 7 to 1.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-002]
        task_refs: []
      - id: AC-003
        type: acceptance-criterion
        statement: Brand derivation and token import produce valid themes with reported adjustments.
        behavior: deriveTheme and importTokens run on valid, low-contrast and invalid inputs.
        expected_result: Valid v2 themes, listed contrast adjustments, reported unknown tokens and rejected invalid values.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-003]
        task_refs: []
      - id: AC-004
        type: acceptance-criterion
        statement: Theme switching keeps layout and content.
        behavior: One design.json renders under two themes and the preview switcher toggles themes offline.
        expected_result: Identical text and regions with different computed styles, and a working gallery comparison.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-004]
        task_refs: []
      - id: AC-005
        type: acceptance-criterion
        statement: The catalog separates template, layout variant, block and theme.
        behavior: A schema test walks every template composition.
        expected_result: Every referenced block exists and every kind is declared.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-005]
        task_refs: []
      - id: AC-006
        type: acceptance-criterion
        statement: Chart primitives are deterministic, proportional and accessible.
        behavior: Each chart type renders fixture data.
        expected_result: SVG with role img, title, description and data table, proportional geometry and theme palette colors.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-006]
        task_refs: []
      - id: AC-007
        type: acceptance-criterion
        statement: Ops templates cover the requested workflows and states.
        behavior: Each new ops template renders data and its declared states.
        expected_result: Approval, workflow timeline, task, work queue, calendar, notifications, audit, roles and kanban render with operational states.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-007]
        task_refs: []
      - id: AC-008
        type: acceptance-criterion
        statement: Five domain content packs are consistent and complete.
        behavior: A content test reads each pack and its template bindings.
        expected_result: At least four screens per pack, no placeholders and consistent record identities.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-007]
        task_refs: []
      - id: AC-009
        type: acceptance-criterion
        statement: Nine dashboard types support reading, detection and next action.
        behavior: Each dashboard type renders its regions and charts.
        expected_result: KPI with period and comparison, trend, comparison, distribution, attention with next action, filters, drill-down and funnel where relevant, with labelled units and baselines.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-006, R-008]
        task_refs: []
      - id: AC-010
        type: acceptance-criterion
        statement: Landing pages are composed from sections with a clear conversion path.
        behavior: Nine pages render from at least fourteen catalogued sections at 1440 and 390 pixels.
        expected_result: One primary call to action in the first viewport, a repeated call to action and pricing, testimonials, FAQ and contact available.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-009]
        task_refs: []
      - id: AC-011
        type: acceptance-criterion
        statement: The advisor returns distinct, explained and deterministic options.
        behavior: recommendDesignOptions runs on at least twelve fixture briefs including insufficient ones.
        expected_result: Two or three distinct options with trade-offs, previews and a reasoned default, stable output, or clarifying questions for insufficient briefs.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-010]
        task_refs: []
      - id: AC-012
        type: acceptance-criterion
        statement: The handoff package is complete, regenerable and accepted by the handoff contract.
        behavior: A selection produces the package and an edited design.json is regenerated.
        expected_result: Valid DTCG tokens, CSS variables, component map and states, changed HTML and hash after edits and acceptance by the design handoff validator.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-011]
        task_refs: []
      - id: AC-013
        type: acceptance-criterion
        statement: Catalog, renderer, gallery and thumbnails stay synchronized.
        behavior: A consistency test walks every template and variant.
        expected_result: Each has a renderer, gallery entry and current-revision thumbnail, and gallery filters work.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-012]
        task_refs: []
      - id: AC-014
        type: acceptance-criterion
        statement: Every template renders cleanly on desktop, tablet and mobile.
        behavior: A browser test renders each template and state at 1440, 768 and 390 pixels.
        expected_result: No horizontal overflow, clipped text, page errors or network requests, with saved screenshots.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-013]
        task_refs: []
      - id: AC-015
        type: acceptance-criterion
        statement: Default templates meet the measured craft profile of their surface.
        behavior: The craft probe scores each default template.
        expected_result: Every measured dimension scores two, and landing pages with expressive themes pass the landing profile.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-013, R-014]
        task_refs: []
      - id: AC-016
        type: acceptance-criterion
        statement: Craft rules are surface aware without relaxing accessibility.
        behavior: Rules and the scorer apply ops, dashboard and landing profiles.
        expected_result: Ops and dashboard tropes are rejected, landing expressiveness requires theme declaration and contrast rules are unchanged.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-014]
        task_refs: []
      - id: AC-017
        type: acceptance-criterion
        statement: Rubric v2 scores nine dimensions and never passes unverified work.
        behavior: The scoring function runs with complete, partial and capture-less evidence.
        expected_result: Anchored scores per dimension, separated objective and aesthetic results, not-verified when a required dimension is NOT RUN and no craft score without capture provenance.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-015]
        task_refs: []
      - id: AC-018
        type: acceptance-criterion
        statement: Finding contract v2 enforces complete actionable findings and stays backward compatible.
        behavior: The validator runs on complete, incomplete, external-subject and legacy v1 findings.
        expected_result: Incomplete v2 findings are rejected, external subjects pass and v1 fixtures stay valid.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-016]
        task_refs: []
      - id: AC-019
        type: acceptance-criterion
        statement: The benchmark measures detection quality before and after in CI.
        behavior: The deterministic runner scores at least thirty labelled cases for baseline and current.
        expected_result: Per-class recall, misses, false positives and insufficient-evidence accuracy, current not worse than baseline, recall at least 0.9 on detectable labels and zero false positives on clean cases.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-017]
        task_refs: []
      - id: AC-020
        type: acceptance-criterion
        statement: The coverage matrix records every need before and after.
        behavior: A document test reads the coverage matrix.
        expected_result: Every requested need has a before and after status and a template link.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-018]
        task_refs: []
      - id: AC-021
        type: acceptance-criterion
        statement: Independent reviews are recorded, repaired and re-reviewed.
        behavior: UX and visual accessibility reviewers assess blind before consolidation.
        expected_result: Triaged findings, applied repairs and a re-review with no open blocking finding.
        verification_kind: manual
        blocking: true
        requirement_refs: [R-019]
        task_refs: []
      - id: AC-022
        type: acceptance-criterion
        statement: Repository validation and constraints hold.
        behavior: Skill, hygiene, executable reference and end-to-end checks run in CI.
        expected_result: All pass, the design router stays within 8 KiB and no dependency or skill directory is added.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-020]
        task_refs: []
      - id: AC-023
        type: acceptance-criterion
        statement: Delivery artifacts are published with traceable acceptance criteria.
        behavior: The integration owner creates issues, the pull request and the evidence document.
        expected_result: Linked epic and issues with criteria, a pull request checklist and an evidence document listing fixtures, mocks, limitations and unverified items.
        verification_kind: manual
        blocking: true
        requirement_refs: [R-021]
        task_refs: []
      - id: AC-024
        type: acceptance-criterion
        statement: Existing patterns, examples, selection and handoff keep working.
        behavior: Existing library, selection and handoff tests run against the upgraded library.
        expected_result: All 42 legacy variants and 12 examples render and their tests pass.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-005, R-020]
        task_refs: []
      - id: A-001
        type: assumption
        statement: Playwright and Chromium are available locally through the existing environment variables.
        source: inferred
        confidence: high
        status: confirmed
        blocking: false
        evidence_refs: []
        consequence_if_wrong: Browser evidence becomes NOT RUN.
        validation_method: Run the design visual browser test.
        owner: integration-owner
        rationale: Thumbnails were captured with these paths on 2026-12-19.
        impacted_refs: [R-013]
      - id: A-002
        type: assumption
        statement: Core UI component names come from sdcorejs-blueprint 470802f4 and remain candidate mappings.
        source: inferred
        confidence: medium
        status: proposed
        blocking: false
        evidence_refs: []
        consequence_if_wrong: Component maps diverge from the installed library.
        validation_method: Compare mappings with the pinned blueprint revision.
        owner: ops-author
        rationale: The blueprint is the only documented Core UI pattern source.
        impacted_refs: [R-011]
      - id: A-003
        type: assumption
        statement: CI runs on Linux where the Windows-only environment failures do not occur.
        source: inferred
        confidence: high
        status: proposed
        blocking: false
        evidence_refs: []
        consequence_if_wrong: CI fails for reasons unrelated to this change.
        validation_method: Read the pull request CI result.
        owner: integration-owner
        rationale: Failures observed locally are symlink, long path, tar, Python and CRLF specific.
        impacted_refs: [R-020]
      - id: A-004
        type: assumption
        statement: The deterministic benchmark measures detectors and contract conformance, not model judgement quality.
        source: inferred
        confidence: high
        status: confirmed
        blocking: false
        evidence_refs: []
        consequence_if_wrong: Benchmark conclusions overstate reviewer quality.
        validation_method: Report deterministic and live layers separately.
        owner: review-author
        rationale: Live model runs are optional per D-005.
        impacted_refs: [R-017]
      - id: D-001
        type: decision
        statement: Use a token-first composable block architecture.
        question: Which upgrade direction?
        selected_value: token-first composable blocks
        source: explicit-user
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Only this direction yields truly distinct themes and scalable coverage without duplicating renderers.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-001, R-005, R-012]
        task_refs: []
      - id: D-002
        type: decision
        statement: Hand off editable designs as HTML, design.json, DTCG tokens, CSS variables and a component map.
        question: Which editable handoff format?
        selected_value: html-design-json-dtcg-css-component-map
        source: explicit-user
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Regenerable, offline and dependency free.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-011, AC-012]
        task_refs: []
      - id: D-003
        type: decision
        statement: Apply craft rules per surface.
        question: How do craft rules treat expressive themes?
        selected_value: surface-aware with theme-declared landing expressiveness
        source: explicit-user
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Premium and creative landing themes need expressiveness while work surfaces stay strict.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-014, AC-016]
        task_refs: []
      - id: D-004
        type: decision
        statement: Deliver on one branch with per-phase commits and one final pull request after consent.
        question: How is code delivered?
        selected_value: single-branch-phase-commits-one-pr
        source: explicit-user
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Keeps one reviewable change set and avoids repeated rebases.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-021, AC-023]
        task_refs: []
      - id: D-005
        type: decision
        statement: Run the benchmark deterministically in CI and keep live model runs optional.
        question: Does the benchmark run live models?
        selected_value: deterministic-ci-live-optional
        source: explicit-user
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Repeatable evidence without unplanned cost.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-017, AC-019]
        task_refs: []
      - id: D-006
        type: decision
        statement: Use TDD for logic modules and post-hoc tests for templates and rendering.
        question: Which coverage approach?
        selected_value: tdd-logic-post-hoc-templates
        source: approved-spec
        status: proposed
        blocking: false
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Logic is contract heavy while templates are visual scaffolding.
        supersedes: null
        revisit_condition: User changes the coverage approach during spec review.
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [AC-003, AC-006, AC-011, AC-017, AC-018]
        task_refs: []
      - id: D-007
        type: decision
        statement: Use system font stacks only.
        question: How do themes vary typography?
        selected_value: system-font-stacks
        source: approved-spec
        status: proposed
        blocking: false
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Previews stay offline and deterministic.
        supersedes: null
        revisit_condition: A licensed font bundle is approved.
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-001, R-002]
        task_refs: []
      - id: D-008
        type: decision
        statement: Extend existing skill refs without new skills and keep the design router within 8 KiB.
        question: Where does new guidance live?
        selected_value: refs-only-router-budget
        source: approved-spec
        status: proposed
        blocking: false
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: AGENTS.md forbids unapproved skills and the router budget is tested.
        supersedes: null
        revisit_condition: The user approves a new skill.
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-020, AC-022]
        task_refs: []
      - id: D-009
        type: decision
        statement: Build nine dashboard types from a few dashboard layouts plus domain content.
        question: How are dashboard types produced?
        selected_value: layouts-plus-content-packs
        source: approved-spec
        status: proposed
        blocking: false
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Avoids nine renderers while keeping distinct content.
        supersedes: null
        revisit_condition: A dashboard type needs a region no layout supports.
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-008, AC-009]
        task_refs: []
      - id: D-010
        type: decision
        statement: Ship CRM, ERP, HRM, Sales and Inventory packs with fictional English data.
        question: Which domain content packs?
        selected_value: crm-erp-hrm-sales-inventory-fictional
        source: approved-spec
        status: proposed
        blocking: false
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Matches the requested domains and keeps source English only.
        supersedes: null
        revisit_condition: The user names additional domains.
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-007, AC-008]
        task_refs: []
      - id: D-011
        type: decision
        statement: Keep the advisor deterministic with documented intent extraction by the agent.
        question: How are natural-language briefs turned into options?
        selected_value: agent-extracts-intent-code-ranks-deterministically
        source: approved-spec
        status: proposed
        blocking: false
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Testable output without model calls in library code.
        supersedes: null
        revisit_condition: Deterministic ranking cannot express a required brief.
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-010, AC-011]
        task_refs: []
      - id: D-012
        type: decision
        statement: Create one epic and six workstream issues after spec approval.
        question: How are GitHub issues organized?
        selected_value: epic-plus-six-workstreams
        source: explicit-user
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: The goal requests issues with verifiable acceptance criteria.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-021, AC-023]
        task_refs: []
      - id: INV-001
        type: invariant
        statement: Previews are self-contained and deterministic, make no network request and keep the CSP-hashed script.
        protected_refs: [R-004, R-013, AC-014]
        task_refs: []
        evidence_refs: []
      - id: INV-002
        type: invariant
        statement: A preview, selection or score is design feedback and never approval.
        protected_refs: [R-010, R-011, R-015]
        task_refs: []
        evidence_refs: []
      - id: INV-003
        type: invariant
        statement: Existing preview inputs, selections, handoffs and review outputs stay valid.
        protected_refs: [R-001, R-016, AC-024]
        task_refs: []
        evidence_refs: []
      - id: INV-004
        type: invariant
        statement: Skill and reference source stays English only and locale neutral.
        protected_refs: [R-020, AC-022]
        task_refs: []
        evidence_refs: []
      - id: INV-005
        type: invariant
        statement: Every theme on every surface meets the contrast floor.
        protected_refs: [R-002, R-014, AC-002, AC-016]
        task_refs: []
        evidence_refs: []
      - id: INV-006
        type: invariant
        statement: Review stays read-only and an unverified dimension never yields a passing verdict.
        protected_refs: [R-015, R-016, AC-017]
        task_refs: []
        evidence_refs: []
      - id: INV-007
        type: invariant
        statement: The sdcorejs-design router stays within 8 KiB.
        protected_refs: [R-020, AC-022]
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
          - { id: R-009, type: requirement }
          - { id: R-010, type: requirement }
          - { id: R-011, type: requirement }
          - { id: R-012, type: requirement }
          - { id: R-013, type: requirement }
          - { id: R-014, type: requirement }
          - { id: R-015, type: requirement }
          - { id: R-016, type: requirement }
          - { id: R-017, type: requirement }
          - { id: R-018, type: requirement }
          - { id: R-019, type: requirement }
          - { id: R-020, type: requirement }
          - { id: R-021, type: requirement }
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
          - { id: AC-012, type: acceptance-criterion }
          - { id: AC-013, type: acceptance-criterion }
          - { id: AC-014, type: acceptance-criterion }
          - { id: AC-015, type: acceptance-criterion }
          - { id: AC-016, type: acceptance-criterion }
          - { id: AC-017, type: acceptance-criterion }
          - { id: AC-018, type: acceptance-criterion }
          - { id: AC-019, type: acceptance-criterion }
          - { id: AC-020, type: acceptance-criterion }
          - { id: AC-021, type: acceptance-criterion }
          - { id: AC-022, type: acceptance-criterion }
          - { id: AC-023, type: acceptance-criterion }
          - { id: AC-024, type: acceptance-criterion }
          - { id: A-001, type: assumption }
          - { id: A-002, type: assumption }
          - { id: A-003, type: assumption }
          - { id: A-004, type: assumption }
          - { id: D-001, type: decision }
          - { id: D-002, type: decision }
          - { id: D-003, type: decision }
          - { id: D-004, type: decision }
          - { id: D-005, type: decision }
          - { id: D-006, type: decision }
          - { id: D-007, type: decision }
          - { id: D-008, type: decision }
          - { id: D-009, type: decision }
          - { id: D-010, type: decision }
          - { id: D-011, type: decision }
          - { id: D-012, type: decision }
          - { id: INV-001, type: invariant }
          - { id: INV-002, type: invariant }
          - { id: INV-003, type: invariant }
          - { id: INV-004, type: invariant }
          - { id: INV-005, type: invariant }
          - { id: INV-006, type: invariant }
          - { id: INV-007, type: invariant }
        tombstones: []
  goal_backward_review:
    schema_version: 1
    mode: "sdcorejs-plan:goal-backward"
    stage: spec
    future_gaps: []
  architecture_gate:
    valid: true
    required: true
    status: required
    signals: [conflicting-independent-unit-decisions, integration-owner-dependency-direction, public-api-contract]
    bypass: null
    rationale: Public schemas for theme v2, block and template composition, design.json and DTCG export and finding contract v2 change; four independent authors must share tokens, blocks and charts; the foundation must freeze before fan-out.
  contract_id: design-system-upgrade-20261219
  requirement_id: design-system-upgrade
  approved_spec_path: ""
  approved_spec_hash: ""
  supersedes: null
  target_root: C:/Users/Admin/Documents/sdcorejs/sdcorejs-agent-design-upgrade
  target_root_kind: sdcorejs-agent-authoring-repo
  owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  owner_repository_role: standalone
  owner_module_id: null
  execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
  track: workflow
  stack_profile: markdown-skill-pack
  profile_confidence: high
  source_requirement_context: brainstorming 2026-12-19 direction 1 with handoff, craft, delivery and benchmark decisions
  acceptance_criteria_count: 24
  manual_criteria_count: 2
  non_goals:
    - Production Angular or Next.js code generation
    - Figma or Claude Design canvas export
    - Live model benchmark runs by default
    - New skills or production ADLC expansion
    - Network fonts, images or scripts in previews
    - Runtime drag and drop, scheduling or form submission
    - Vietnamese content in source
  risks:
    - Very large scope for one round
    - Design router 8 KiB budget
    - Backward compatibility of previews and findings
    - Subjective theme distinctness
    - Browser test duration and availability in CI
    - Deterministic benchmark mistaken for model quality
    - Blueprint lacks dashboard, landing and theme standards
  assumptions:
    - A-001 local Playwright and Chromium
    - A-002 Core UI names from sdcorejs-blueprint 470802f4
    - A-003 Linux CI
    - A-004 deterministic benchmark scope
  redaction_applied: true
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

## Authority and review provenance

- Approval: User selected option 1 'Duyệt' (Approve) in the spec approval question on 2026-12-19 after the chat summary of this draft. Approval source `explicit-user-choice`; the user answered the gate after a chat summary, so full document review is not recorded.
- Self-review: no placeholders; decision coverage valid at spec stage with 0 blockers and 59 future planning gaps; architecture gate re-classified as required with signals conflicting-independent-unit-decisions, integration-owner-dependency-direction and public-api-contract; text hygiene passed. The spec exceeds two pages; it is kept as an umbrella contract and the plan splits it into phases.

## Skill provenance

sdcorejs-spec (self-review attempt 1 / 3; authority: explicit-user-choice)
