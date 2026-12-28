---
approval_source: explicit-user-choice
approved_at: 2026-12-18T18:20:56.000Z
approved_by: user
artifact_id: architecture-design-system-upgrade-20261219-r1
artifact_kind: architecture
change_control:
  change_reason: Initial explicit architecture approval
  revision: 1
  supersedes: null
change_ref: design-system-upgrade-20261219
commit_policy: with-change
contract_id: design-system-upgrade-20261219
document_review_performed: true
execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
instruction_reference: User selected option 1 'Duyệt' (Approve) in the architecture approval question on 2026-12-19 after a chat summary of this draft revision.
integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
owner: sdcorejs-architecture
owner_module_id: null
owner_repository_id: github.com/sdcorejs/sdcorejs-agent
owner_repository_role: standalone
parent_references:
  - approval_hash: sha256:v1:e0b8853d917a43b79c2ff7035f4d3eed229af599553d49331a28ce104818387e
    artifact_id: spec-design-system-upgrade-20261219-r1
    artifact_kind: spec
    repository_id: github.com/sdcorejs/sdcorejs-agent
    revision: 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88
parent_repository_id: null
redaction_applied: true
repository_relative_path: .sdcorejs/architecture/workflow/2026-12-19-01-10-design-system-upgrade.md
requirement_id: R-001
schema_version: 1
sourceDraftPath: .sdcorejs/docs/architecture/2026-12-19-01-10-design-system-upgrade-architecture.md
source_plan: none
source_revision: 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88
source_spec: .sdcorejs/specs/workflow/2026-12-19-00-37-design-system-upgrade.md
stack_profile: markdown-skill-pack
status: approved
supersedes: null
target_root_kind: sdcorejs-agent-authoring-repo
track: workflow
approval_hash: sha256:v1:b3228491995daf9f7e28888173ce457210e872f0dc44b02b915a087c3851a3a7
---
> Immutable approved architecture. Own path/hash are derived from verified frontmatter into the handoff context; they are not embedded in the hashed contract.

# Design system upgrade - Approved Architecture

Companion to the [approved spec](../../specs/workflow/2026-12-19-00-37-design-system-upgrade.md). Exact spec identity: `spec-design-system-upgrade-20261219-r1` at `sha256:v1:e0b8853d917a43b79c2ff7035f4d3eed229af599553d49331a28ce104818387e`.

## Approved contract

`draft` · revision 1 · gate `required` (`conflicting-independent-unit-decisions`, `integration-owner-dependency-direction`, `public-api-contract`) · track `workflow` · spec `spec-design-system-upgrade-20261219-r1`

Bản này chỉ ghi các quyết định mà nền tảng và 6 vai trò ghi (Theme, Ops, Dashboard, Landing, Review, Benchmark) có thể hiểu khác nhau nếu làm độc lập. Thứ tự file và task thuộc về plan. Bản đã sửa theo một lượt review architecture độc lập, chỉ đọc (3 blocker, 14 important, 4 minor; xem mục 7).

## 1. Gate và ownership

- Gate `required`, 3 tín hiệu và lý do giữ nguyên từ spec đã duyệt (`sha256:v1:e0b8853d…`).
- Owner là `github.com/sdcorejs/sdcorejs-agent` (standalone). Repository này cũng là execution host và integration owner. Không có repository con.
- Nền tảng do integration owner làm và đóng băng trước khi chia việc. Nền tảng tạo sẵn stub cho mọi file tác giả với export shape cố định. Sau khi đóng băng, quyền ghi stub chuyển sang tác giả tương ứng (mục 4).
- Hai reviewer độc lập (UX, Visual/A11y) chỉ đọc, không sở hữu file.

## 2. Hợp đồng công khai

### PC-001 · Theme v2, `tokens.mjs`, `brand-tokens.mjs` và CSS variable

**Dạng theme v2:**
- Định danh: `schema_version: 2`, `id`, `name`, `direction`, `source_refs[]` (id trong `sources.json`).
- `expressiveness` = `{gradient, multi_accent, centered_hero}`, tất cả kiểu boolean.
- `color` = `{light, dark?}`. Mỗi mode có `bg`, `surface`, `surface_alt`, `text`, `muted`, `border`, `accent`, `accent_text`, `soft`, `focus`, cùng `status` = `{neutral|info|success|warning|danger: {fg, bg}}`.
- `typography`:
  - `family` = `{body, heading, mono}`, chỉ font stack hệ thống
  - `scale` = mảng px tăng dần, ≥ 6 bậc
  - `weight` = `{regular, medium, semibold, bold}`
  - `line_height` = `{tight, normal, relaxed}`
  - `tracking` = `{heading, body}`
- `spacing` = `{unit, scale[]}`.
- `density` = `compact | comfortable | spacious`.
- `radius` = `{sm, md, lg, pill}`.
- `elevation` = `{flat, raised, overlay, border_width}`.
- `chart` = `{categorical[≥6], sequential[≥5], diverging[≥5]}`.

**Theme ID và theme mặc định theo profile:**
- 9 theme mới: `enterprise`, `minimal`, `modern-saas`, `premium`, `editorial`, `creative`, `dark`, `high-contrast`, `data-dense`.
- Theme mặc định: `ops` → `enterprise`, `dashboard` → `data-dense`, `web` → `modern-saas`.
- 6 theme cũ giữ id, file và mục `catalog.themes` hiện có.
- Nguồn theme in-house: `source_refs` trỏ tới một entry `sources.json` cho chính repository này tại revision đầy đủ `35917d36fa9b67ca56dd0bcf8c1f00a61fabda88`, có sha256 và license trong `licenses/`. Entry này phải qua `validateLibrary` như mọi nguồn khác.

**`tokens.mjs`** — pure, không import gì, nhận object chứ không nhận id:
- `THEME_TOKEN_GROUPS` = `typography`, `spacing`, `density`, `radius`, `elevation`, `color`, `status`, `chart`.
- `validateTheme(theme)`.
- `upgradeTheme(v1)`: giữ màu cũ. Màu thiếu được suy ra theo độ sáng `bg`, nên nền tối nhận status palette tối.
- `resolveTheme(theme, {mode})`.
- `themeCssVariables(theme, {mode})`.
- `exportTokens(theme, {format: 'dtcg' | 'css'})`.
- `contrastRatio`, `checkThemeContrast(theme)`.
- `themeDistance(a, b)` theo predicate cố định ở mục 2a.
- `themeCraftScale(theme)` trả về object cùng shape với `CRAFT_SCALE_FALLBACK`:
  - `font_sizes_px` là các bậc `scale` nhỏ hơn 40;
  - `display_sizes_px` là các bậc từ 40 trở lên, hoặc lấy ramp mặc định khi theme không có bậc nào như vậy;
  - `radii_px` = `[sm, md, lg]`;
  - `spacing_step_px` = `spacing.unit`;
  - `max_accent_hues` = 3 khi bật `multi_accent`, ngược lại = 1.

**`brand-tokens.mjs`** (Theme sở hữu), chỉ import `tokens.mjs`:
- `deriveTheme({brand_color, font_stack?, base?, mode?, expressiveness?})` trả `{theme, adjustments[]}`.
- `importTokens(input, {format: 'dtcg' | 'css'})` trả `{theme, adjustments[], unknown[]}`.
- Giá trị sai ném `TypeError`.

**CSS variable** (danh sách đầy đủ, tên mới viết kebab-case):
- **Giữ nguyên tên cũ:** `--pp-bg`, `--pp-surface`, `--pp-text`, `--pp-muted`, `--pp-border`, `--pp-accent`, `--pp-accent_text`, `--pp-soft`, `--pp-font`, `--pp-success|warning|danger|info`, `--pp-fs-<px>`, `--pp-display-<px>`, `--pp-radius-<px>`.
- **Thêm mới:**
  - Màu: `--pp-surface-alt`, `--pp-focus`, `--pp-status-<tone>-fg|bg`.
  - Chữ: `--pp-font-body|heading|mono`, `--pp-type-<n>` (chỉ số bậc trong scale, n từ 1, không đặt tên theo px), `--pp-weight-<name>`, `--pp-lh-<name>`, `--pp-tracking-heading|body`.
  - Khoảng cách: `--pp-space-<n>`.
  - Bo góc và độ nổi: `--pp-radius-sm|md|lg|pill`, `--pp-shadow-flat|raised|overlay`, `--pp-border-width`.
  - Chart: `--pp-chart-cat-<n>`, `--pp-chart-seq-<n>`, `--pp-chart-div-<n>`.
- **Mode:** do attribute `data-mode="light|dark"` trên `.pp-frame` quyết định, không dùng `prefers-color-scheme`.
- **Theme switcher:** đổi attribute `data-theme` trên `.pp-frame`.

**Tương thích:**
- `validateTokens` và override `preview.tokens` giữ đủ 13 key cũ (9 key mặc định + 4 status).
- `loadTheme` và `catalog.themes` không đổi, nên test đếm theme hiện tại vẫn đúng.
- Theme mới đọc qua `loadThemeV2(id)` trong `library.mjs`. Hàm này đọc theme cũ qua `upgradeTheme`.

#### 2a. Predicate `themeDistance`

Mỗi nhóm "khác nhau" khi thoả điều kiện tương ứng. Kết quả là số nhóm khác nhau, từ 0 đến 8.

| Nhóm | Khác khi |
|---|---|
| `typography` | `family.body` hoặc `family.heading` khác, hoặc có bậc `scale` lệch ≥ 2 px |
| `spacing` | `unit` khác, hoặc `scale` khác |
| `density` | giá trị khác |
| `radius` | `md` lệch ≥ 2 px, hoặc `pill` khác |
| `elevation` | `raised` khác, hoặc `border_width` khác |
| `color` | một trong `bg`, `surface`, `accent` (mode light) khác |
| `status` | một `status.<tone>.fg` khác |
| `chart` | một trong 3 màu `categorical` đầu khác |

### PC-002 · Catalog, từ vựng và ID

**Nguồn catalog:**
- `catalog.json` cũ giữ nguyên. Mỗi pattern cũ được coi là template với `legacy_pattern: true`, dùng renderer cũ.
- Fragment mới: `catalog/ops.json`, `catalog/dashboard.json`, `catalog/web.json` và `catalog/themes.json`.
  - Dạng fragment: `{schema_version: 1, kind: 'catalog-fragment', profile, templates[], blocks[], themes[]}`.
  - `library.mjs` gộp các nguồn theo thứ tự `catalog.json` → ops → dashboard → web → themes.
  - Trùng id là lỗi.
  - Block id được validate từ fragment, `library.mjs` không import `blocks.mjs`.

**Template:**
- Trường:
  ```text
  {id, kind: 'template', name, profile, surfaces[], jobs[], domains[],
   data_shapes[], style_tags[], layout_family,
   variants: [{id, name, regions: [{id, block, bind?}]}],
   states[], source_refs[]}
  ```
- `surfaces[]` dùng tập surface của `uiux/catalog.json`.
- `profile` là `ops | dashboard | web`.

**Block:**
- Trường:
  ```text
  {id, kind: 'block', profile, slots: {<slot>: 'text'|'list'|'table'|'chart'|'record'|'form'|'media'},
   modifiers[], component_refs: {angular_core_ui: [row], nextjs: [row]}, source_refs[]}
  ```
- `row` có cùng dạng với `component_mapping` của handoff: `{need, component, status: 'candidate', evidence_refs[]}`. Evidence trỏ tới `sdcorejs-blueprint@470802f42f0151232ff3515beb401e3b6cf50692`.

**Label:** mỗi fragment có thể khai báo `labels: {<key>: <English default>}`. `library.mjs` gộp chúng thành `TEMPLATE_LABELS[profile]`. Key là tuỳ chọn khi tạo preview.

**Tiền tố ID:**
- Template ops `op-*` (có sẵn cùng không gian tên với pattern cũ, không được trùng). Bản nâng cấp work queue và kanban là template mới `op-work-queue` và `op-kanban`; `op-board` và các pattern cũ giữ nguyên.
- Dashboard `dash-*`.
- Trang landing `web-page-<type>` (tránh trùng `web-product`/`web-service` cũ).
- Block `blk-op-*`, `blk-dash-*`, `blk-web-*`.
- Content pack `pack-<name>`.

**Từ vựng đóng băng.** Thêm giá trị phải qua integration owner.
- **Domains:** `generic`, `crm`, `erp`, `hrm`, `sales`, `inventory`.
- **Jobs:** 21 job cũ, cộng thêm `approve-requests`, `follow-workflow`, `manage-tasks`, `schedule-work`, `review-notifications`, `audit-changes`, `manage-access`, `plan-board`, `monitor-kpis`, `analyze-trends`, `investigate-anomalies`, `convert-visitors`, `capture-leads`, `sell-products`, `show-work`.
- **`layout_family`:** `list`, `split`, `detail`, `form`, `wizard`, `drawer`, `tree`, `board`, `calendar`, `timeline`, `inbox`, `matrix`, `settings`, `files`, `conversation`, `review`, `dash-grid`, `dash-narrative`, `dash-monitor`, `web-long`, `web-short`, `web-catalog`, `web-docs`, `web-form`.
- **Bảng ánh xạ pattern cũ sang `layout_family`:**

  | Pattern | Family |
  |---|---|
  | `op-list` | `list` |
  | `op-tree` | `tree` |
  | `op-split` | `split` |
  | `op-detail` | `detail` |
  | `op-form` | `form` |
  | `op-wizard` | `wizard` |
  | `op-drawer` | `drawer` |
  | `op-hierarchy` | `tree` |
  | `op-dashboard` | `dash-grid` |
  | `op-board` | `board` |
  | `op-settings` | `settings` |
  | `op-files` | `files` |
  | `op-messages` | `conversation` |
  | `op-review` | `review` |
  | `web-product` | `web-long` |
  | `web-service` | `web-long` |
  | `web-pricing` | `web-short` |
  | `web-editorial` | `web-docs` |
  | `web-docs` | `web-docs` |
  | `web-catalog` | `web-catalog` |
  | `web-contact` | `web-form` |
  | `web-faq` | `web-short` |

- **Profile sang surface:**
  - `ops` ← `enterprise-portal`, `mobile-web`
  - `dashboard` ← `dashboard`
  - `web` ← `public-website`, `landing-page`

### PC-003 · `charts.mjs`

- **Hàm:** `renderChart(spec)`, pure, không import gì.
- **`spec`:**
  - `id` (bắt buộc, dùng làm tiền tố id cho `aria-labelledby`)
  - `type`: `kpi | line | area | bar | grouped-bar | stacked-bar | histogram | donut | funnel`
  - `title`, `description`, `unit`, `period`
  - `categories[]`, `series: [{name, values[]}]`
  - `baseline?`, `target?`
- **Output:** `<figure>` chứa:
  - `<svg role="img" aria-labelledby>` có `<title>` và `<desc>`;
  - nhãn trực tiếp trên dữ liệu;
  - `<figcaption>` có đơn vị và kỳ;
  - `<table>` dữ liệu thay thế.
- **Màu:** `var(--pp-chart-cat|seq|div-<n>)`.
- **Tất định:** làm tròn cố định, không dùng `Date`, không dùng random. Input sai ném `TypeError`.
- **Cách dùng:** block import trực tiếp `charts.mjs`; `ctx` không mang chart.
- **Bảng drill-down** không nằm trong `charts.mjs`. Nó là `dataTable` trong `render-shared.mjs`, xem PC-011.

### PC-004 · Content pack

**Vị trí và owner:**

| Thư mục | Owner |
|---|---|
| `content-packs/domains/<domain>.json` | Ops |
| `content-packs/dashboards/<type>.json` | Dashboard |
| `content-packs/web/<page>.json` | Landing |

**Dạng:** `{id, kind: 'content-pack', domain, screens: [{id, template, variant, content}]}`.
- `content` có dạng `{regions: {<regionId>: <slot values>}}` cho template mới, và `{pattern: <legacy content>}` cho template `legacy_pattern`. Content cũ được validate bằng `validatePatternPreview` như hiện tại. Pack được phép bind tới template cũ với dạng content này.
- Dữ liệu hư cấu, tiếng Anh. Mã bản ghi nhất quán trong cùng pack.
- `sample-content.json` cũ giữ nguyên.

### PC-005 · `design.json`, gói bàn giao và nơi lưu

**`design.json`:**
```text
{schema_version: 1, kind: 'sdcorejs-design',
 template: {id, variant}, theme: {id} | {inline: themeV2}, mode,
 switch_themes[≤4], overrides: {tokens: {<dotted path>: value}},
 content: {regions: {}} | {pattern: {}}, state: {base, modifiers[]}, viewport,
 locale, labels, library_revision}
```

**Render** (trong `render-template.mjs`):
- `renderDesignDocument(design)` trả về HTML tự chứa.
- `renderDesignFragment(design, {scope})` trả về markup và style giới hạn trong scope, không có script, dùng cho visual companion (PC-012).
- Template `legacy_pattern` được render bằng `renderPatternDocument(createPatternPreview({pattern_id, variant, theme_id: 'project', tokens: legacyTokens(theme), content: design.content.pattern, …}))`, trong đó `legacyTokens(theme)` suy ra 13 token phẳng. Font stack v2 được ánh xạ về token `font` cũ (`sans | serif | mono`) theo họ chung cuối stack. Template cũ không có theme switcher; `switch_themes` bị bỏ qua.

**`buildHandoffPackage(design)`** trả về `{files, sha256, editable_preview_sha256}`:
- `files` gồm `design.json`, `tokens.json` (W3C DTCG), `tokens.css`, `preview.html` (= `renderDesignDocument(design)`), `component-map.json` (các row cùng dạng `component_mapping`) và `states.json`.
- Cùng input cho byte giống hệt.

**Nơi lưu:**
- `preview.html` được ghi vào category `wireframe` hiện có, tại `.sdcorejs/design/wireframes/<feature>/<screen>.html`. Đây là file handoff bind qua `editable_source.format: html`, `sha256:v1:<editable_preview_sha256>`; luật hiện tại không đổi.
- 5 file dữ liệu còn lại nằm ở `.sdcorejs/design/packages/<feature>/<screen>/<file>`, với `<file>` thuộc tập cố định `design.json`, `tokens.json`, `tokens.css`, `component-map.json`, `states.json`.
- Thư mục `packages` dùng category mới `package` trong `DESIGN_ASSET_CATEGORIES`, với luật đường dẫn 3 cấp riêng. Các category hiện có giữ luật 2 cấp.
- Integration owner cập nhật mọi consumer của luật đường dẫn (`classifyDesignArtifactPath`, `classifyArtifact`) và test tương ứng:
  - consumer: `cleanup-engine`, `artifact-lifecycle`, `offer-policy.mjs`, `product-ledger.mjs`;
  - test: `artifact-path-convention`, `convention-artifact-lifecycle`, `governed-delivery-integration`, `product-task-breakdown-contract`.

**Handoff:**
- `component-map.json` được chép vào `component_mapping`.
- Trường tuỳ chọn `package_refs` liệt kê 5 file dữ liệu. Mỗi file được validate theo category `package` và sha256.

### PC-006 · `advisor.mjs`

**Hàm:** `recommendDesignOptions(intent, {limit = 3})`.

**`intent`:** `{profile, jobs[], domain?, data_shapes?, audience?, tone?, density?, brand?, constraints?}`, trong đó jobs/domain/data_shapes lấy từ từ vựng PC-002.

**Kết quả:**
- Đủ dữ liệu: `{status: 'options', options: [...2–3], recommendation: {option_id, reason}}`.
- Thiếu dữ liệu: `{status: 'needs-clarification', questions[]}`.

**Mỗi option:** `{id, label, summary, pros[], cons[], best_when, tradeoff, distinctness, design}`, với `design` là `design.json` đầy đủ.

**Ràng buộc:**
- Mỗi cặp option khác `layout_family` hoặc có `themeDistance ≥ 4`.
- Chọn đề xuất theo điểm; hoà điểm thì xét theo thứ tự id.

**`toComparisonScreen(result)`** tạo screen v2 với preview `{kind: 'design', design}` (PC-012). `pros` và `cons` đi vào `OPTION_KEYS` mới.

**Template cũ:** advisor được phép chọn template `legacy_pattern`. Option như vậy vẫn là preview `design`, nên cùng một lựa chọn luôn đi một đường hash duy nhất (PC-005, PC-012).

### PC-007 · Rubric review v2 (`_refs/shared/design-review.mjs` + `review-design-rubric.md`)

**Hằng:**
- `DESIGN_REVIEW_DIMENSIONS`: `task`, `hierarchy`, `consistency`, `dataviz-ia`, `accessibility`, `responsive`, `interaction`, `conversion`, `feasibility`.
- `DESIGN_REVIEW_PROFILES`:

  | Profile | Dimension bắt buộc | Dimension không áp dụng |
  |---|---|---|
  | `ops` | 8 dimension | `conversion` |
  | `dashboard` | 8 dimension | `conversion` |
  | `web` | 8 dimension | `dataviz-ia` (chỉ áp dụng khi trang có chart) |

**`scoreDesignReview({profile, dimensions})`:**
- Input: mỗi dimension là `{score: 0|1|2|null, status: 'verified'|'not-run', evidence_refs[], aesthetic_notes[]}`.
- Output: `{verdict: 'pass'|'polish'|'rework'|'not-verified', objective_total, missing[], aesthetic[]}`.
- Ngưỡng verdict:
  - `pass` khi mọi dimension bắt buộc được `verified` và đạt 2;
  - `rework` khi có dimension 0;
  - `polish` cho các trường hợp còn lại;
  - `not-verified` khi có dimension bắt buộc `not-run`.
- Thứ tự ưu tiên khi nhiều điều kiện cùng đúng: `not-verified` > `rework` > `polish` > `pass`.
- Ghi chú thẩm mỹ không bao giờ đổi verdict.
- Phần giải thích profile nằm trong `review-design-rubric.md`. `review-visual-craft.md` không tăng quá budget 1300 từ hiện có.

**Phân biệt hai trạng thái:**
- `status` của dimension cho biết check đã chạy hay chưa.
- `verification_status` của finding (PC-008) cho biết lỗi đã được tái hiện hay chưa.

### PC-008 · Finding contract v2 (bổ sung vào `review-contract.mjs`)

**Nhận diện:** finding mang `finding_version: 2`. Nó là một finding uiux v1 đầy đủ cộng thêm trường v2, không thay thế finding v1.

**Phần giữ nguyên của v1:**
- `kind: 'uiux'`, cùng object `uiux` = `{classification, evidence_kind, rule_id, verification, limitation?}`.
- `classification` dùng enum v1 `functional | accessibility | convention | aesthetic`; "khách quan" nghĩa là khác `aesthetic`.
- `dimension` theo luật hiện có (`UIUX_DIMENSIONS[classification]`).
- `limitation` bắt buộc khi `evidence_kind` là `source` hoặc `design-frame`.
- Finding `convention` phải mang đủ trường của consistency finding contract hiện có (`finding_kind`, `confidence`, …).
- Các trường `severity`, `impact`, `required_fix`, `locator`.

**`evidence_kind` theo loại input:**

| Loại input | `evidence_kind` |
|---|---|
| Design hoặc HTML đã render | `rendered` |
| Kiểm tra tương tác | `interaction` |
| Frame, screenshot hoặc frame-note | `design-frame` |
| Chỉ có source | `source` |

**Trường v2 thêm:**
- `id`, `rubric_dimension` (PC-007).
- `target`, theo ngữ pháp `block:<blockId>` | `region:<regionId>` | `selector:<css>` | `frame:<frameId>@<x>,<y>,<w>,<h>`. Benchmark dùng trường này để khớp.
- `evidence` = `{ref, viewport: {name, width_px}, state: {base, modifiers[]}, capture_sha256?}`.
- `verification_status` = `verified | unverified | not-run`.
- `subject`, có hai dạng:
  - `{kind: 'repository', repository_id}`: top-level `repository_id` phải trùng, và `locator` có dạng `path#anchor` để dùng khi sửa.
  - `{kind: 'external', external_ref}`: `repairable: false`. Kiểm tra `repository_id` top-level được thay bằng `external_ref`, và `locator` = `<external_ref>#<target>`.

**Viewport:** `desktop` = 1440, `tablet` = 768, `mobile` = 390.

**Thứ tự kiểm:**
1. Validate trường v2.
2. Chạy check durable, với ngoại lệ `repository_id` cho subject external.
3. Chạy nguyên đường uiux và consistency hiện có.

**Tương thích:** finding không có `finding_version` đi đường v1 như cũ.

### PC-009 · Craft theo profile (`visual-craft.mjs`)

**`CRAFT_SURFACE_PROFILES`** cho `ops`, `dashboard`, `web`. Ánh xạ flag sang luật:

| Flag (chỉ có hiệu lực trên `web`) | Luật được nới |
|---|---|
| `gradient` | bỏ trope `gradient-glass` |
| `centered_hero` | bỏ trope `centered-hero-portal` |
| `multi_accent` | `max_accent_hues` lấy từ scale (= 3) |

Trên `ops` và `dashboard`, flag không có hiệu lực. Contrast không nới ở đâu.

**`scoreCraftEvidence({records, profile, scale, expressiveness, provenance})`:**
- `scale` lấy từ `themeCraftScale(theme)`.
- Với `ops` và `dashboard`, hàm ép `max_accent_hues` về 1 bất kể scale.
- Thiếu `provenance.capture_sha256` hoặc `provenance.viewport` thì trả `{status: 'not-run'}`.

**Tương thích:**
- `scoreCraft`, `combineCraftScore` và các hằng hiện có giữ nguyên chữ ký và giá trị.
- Dòng luật UX-CRAFT-01..10 trong `craft.md` giữ nguyên.
- `craft.md` chỉ thêm một section ngắn trỏ tới rubric, không thêm fence `json craft-constants` thứ hai.
- Phần giải thích profile nằm trong `review-design-rubric.md`.

### PC-010 · Corpus benchmark và luật khớp

**Một ca:** `authoring/evals/design-review-benchmark/cases/<id>/case.json`.
```text
{id, class: 'clean'|'defect'|'insufficient', profile,
 input: {kind: 'design-json'|'html'|'frame-note'|'none', path?},
 viewports[], states[],
 labels: [{rubric_dimension, rule_id, target, detectable: 'deterministic'|'judgement'}]}
```

**Luật khớp:** một label được phát hiện khi có finding v2 cùng `rubric_dimension`, cùng `uiux.rule_id` và cùng `target` (khớp chính xác id block hoặc region).

**Kết quả mong đợi theo class:**

| Class | Đúng khi | Tính là false positive |
|---|---|---|
| `clean` | không có finding khách quan nào | mọi finding khách quan |
| `defect` | mọi label `deterministic` được phát hiện | finding khách quan không khớp label nào |
| `insufficient` | verdict `not-verified` và không có finding `verified` | — |

**Baseline:** `baseline-35917d36.json` gắn với hash corpus và hash `baseline-adapter.mjs`. Adapter chạy các detector tại commit `35917d36` (đọc bằng `git show` vào thư mục tạm). CI chỉ kiểm hash và tính lại kết quả hiện tại.

### PC-011 · Mô hình state, renderer block và binding

**State ID đóng băng:**
- **Base** (thay vùng dữ liệu): `data`, `loading`, `empty`, `no-results`, `error`, `permission-denied`.
- **Modifier** (chồng lên `data`): `validation`, `saving`, `read-only`, `conflict`, `stale`, `bulk-select`.

**Cơ chế:**
- Base state do wrapper vùng của `render-template.mjs` xử lý (cùng thông điệp với renderer cũ). Block chỉ cài modifier mà nó khai báo trong `modifiers[]`.
- `template.states[]` gồm base state cộng modifier, và modifier phải nằm trong hợp các `modifiers[]` của block trong template.
- Block phát markup modifier trong phần tử `[data-when-modifier="<id>"]`. Phần tử này bị ẩn mặc định và hiện bằng CSS khi `.pp-frame[data-modifiers~="<id>"]`. Không cần script mới.

**Renderer block:**
- Chữ ký: `render(block, slots, ctx) → string`, pure, escape mọi text, chỉ dùng CSS variable.
- `ctx` = `{labels, locale, profile, viewport, state, ids}`.
- `bind` là JSON pointer vào `design.content`, mặc định `/regions/<regionId>`.

**Label:**
- Key mới của template nằm trong `TEMPLATE_LABELS[profile]`, gộp từ `labels` của fragment (PC-002).
- Helper dùng chung đọc `SHARED_LABELS`, thuộc nền tảng và nằm trong `render-shared.mjs`.
- `PREVIEW_LABELS` không đổi.
- Mọi key mới có default tiếng Anh và là tuỳ chọn. Một design có `locale` khác `en` phải cung cấp đủ bộ label cho các key mà nó dùng; nếu thiếu, phần tử phụ thuộc bị bỏ, giống luật label tuỳ chọn hiện có.

**Helper dùng chung trong `render-shared.mjs`** (đóng băng; thêm helper phải qua integration owner):
- Cơ bản: `escapeText`, `button(kind)`, `badge(tone)`, `sectionHeader`, `emptyHint`.
- Lọc và phân trang: `filterBar`, `dateRange`, `pagination`.
- Dữ liệu: `dataTable({columns, rows, drill?, row_actions≤3, sortable?})`. Đây cũng là bảng drill-down; `drill` sinh link tới màn chi tiết.
- Hiển thị khác: `kpiTile` (bọc chart `kpi`), `timelineItem`, `avatarInitials`.

**Breakpoint:** container `pattern` trên `.pp-frame`, ngưỡng `56.25rem` (tablet) và `43.75rem` (mobile), cùng giá trị renderer cũ. Attribute `data-viewport` giữ nguyên.

### PC-012 · Preview `design` trong screen v2 và selection

**`screen.mjs`** (bổ sung, không đổi gì sẵn có):
- Thêm `'design'` vào `PREVIEW_KINDS`.
- Thêm `'pros'`, `'cons'`, `'distinctness'` vào `OPTION_KEYS`.

**`selection.mjs`:**
- Preview `kind: 'design'` tạo entry `{option_id, kind: 'design', template_id, variant, theme_id, library_revision, design_sha256, editable_preview_sha256}`, trong đó `editable_preview_sha256` = sha256 của `renderDesignDocument(design)`.
- Entry `pattern` không đổi.

**`design-handoff.mjs`:** chấp nhận cả hai dạng entry. Selection vẫn chỉ là phản hồi thiết kế.

**Quy tắc duy nhất:** preview `design` luôn tạo entry `design` với hash `renderDesignDocument`, kể cả khi template là `legacy_pattern`. Entry `pattern` chỉ sinh từ preview `pattern` của caller cũ.

**Visual companion** (`renderer.mjs`, `static-visual-composer.mjs`, thuộc integration owner):
- Option `design` được nhúng bằng `renderDesignFragment(design, {scope: <optionId>})`.
- Style giới hạn theo option và khối biến của theme được đặt trong `[data-vc-option="<id>"]`. Style template dùng chung được inline một lần.
- Không thêm script hash. Trong companion, option hiển thị tĩnh theo theme của nó, không có switcher.
- Ngoài `screen.mjs` (validate qua `validateDesign` của `library.mjs`), visual companion được phép import `render-template.mjs`, và qua đó import `blocks.mjs`.

### PC-013 · Thumbnail index v2

**File riêng:** `thumbnails/index-v2.json` (`schema_version: 2`) đứng cạnh `thumbnails/index.json` v1. File v1, reader v1 và giới hạn 64 entry không đổi.

**Entry v2:** `{template_id, variant, theme_id, html_sha256, png_sha256, bytes, width, height, file}`. Các trường kiểm toàn vẹn giữ như v1. Tối đa 512 entry. PNG v2 nằm trong `thumbnails/v2/` để không trùng tên với PNG v1. `file` là tên trần (không có `/`), được resolve theo `thumbnails/v2/`.

**Chụp:**
- Chế độ mới `capture-thumbnails.mjs --catalog-v2` có giới hạn 512. Như chế độ cũ, nó ghi vào một thư mục mới; integration owner chép kết quả vào `thumbnails/v2/` và `index-v2.json` sau khi chụp.
- Chỉ chụp theme mặc định của profile cho mỗi variant.
- Chế độ `--catalog` cũ giữ giới hạn 64.

**Fallback:**
- Screen chỉ có preview `pattern`: giữ hành vi "fall back as a whole" hiện có.
- Screen có preview `design`: fallback theo từng option, tức option thiếu thumbnail thì dùng preview sống.

## 3. Ranh giới và chiều phụ thuộc

**Ranh giới:**
- **B-001 · Tách module.** Các module block theo profile (`blocks-ops.mjs`, `blocks-dashboard.mjs`, `blocks-web.mjs`) chỉ thêm mới: không import lẫn nhau, không vá renderer cũ. Chỉ `blocks.mjs` import chúng. Bảo vệ INV-003; kiểm bằng test quét import (VAL-010).
- **B-002 · Không literal trong module mới.** Module mới (`blocks-*`, `styles-<profile>`, `charts`, `render-template`, `render-shared`) không chứa hex, cỡ chữ px hay shadow literal; chúng dùng CSS variable để mọi theme phủ được mọi block. Ngoại lệ là ngưỡng breakpoint của PC-011. Literal cũ (`CRAFT_RENDER_STATUS_TONES`, style gallery) giữ nguyên. Bảo vệ INV-005; kiểm bằng test quét literal (VAL-010).
- **B-003 · Preview offline.** Preview là một HTML tự chứa, giữ CSP hiện tại, chỉ dùng script theo hash, không request mạng. Đổi theme và state bằng attribute.
- **B-004 · Không gọi model.** Code advisor, runner benchmark tất định và CI không gọi model. Harness live là script riêng, chỉ chạy khi được cho phép rõ ràng, không bao giờ chạy trong CI, báo cáo tách riêng.
- **B-005 · Không phải approval.** Selection, preview, đề xuất và điểm chỉ mang thẩm quyền phản hồi thiết kế.
- **B-006 · Stub và rollback.** Nền tảng chỉ phụ thuộc export shape của file tác giả (stub). Lùi một wave tác giả là khôi phục stub, nền tảng vẫn chạy.

**Chiều phụ thuộc** (không có chu trình):
- **Lõi pure:** `tokens.mjs`, `charts.mjs`, `design-review.mjs`, `visual-craft.mjs` không import module nào trong library.
- `render-shared.mjs` không import `library.mjs`; nó có hàm escape riêng.
- `brand-tokens.mjs` → `tokens.mjs`
- `blocks-*.mjs` → `render-shared.mjs`, `charts.mjs`
- `blocks.mjs` → `blocks-*.mjs`
- `library.mjs` → `tokens.mjs`, catalog fragment (đọc JSON)
- `render-template.mjs` → `library.mjs`, `blocks.mjs`, `tokens.mjs`, `styles-*.mjs`
- `advisor.mjs` → `library.mjs`, `tokens.mjs`, `brand-tokens.mjs`, `render-template.mjs`
- `handoff-package.mjs` → `render-template.mjs`, `library.mjs`, `tokens.mjs`
- `selection.mjs` → `render-template.mjs`
- `gallery.mjs`, `thumbnails.mjs`, `capture-thumbnails.mjs` → `library.mjs`, `render-template.mjs`
- Runner benchmark → `render-template.mjs`, `visual-craft.mjs`, `design-review.mjs`, `review-contract.mjs`
- `screen.mjs` không import `blocks.mjs`.
- `renderer.mjs` và `static-visual-composer.mjs` của visual companion → `render-template.mjs`, `thumbnails.mjs`.

## 4. Chủ sở hữu file

Đường dẫn tính từ `_refs/design/visual-library/` trừ khi ghi khác.

| Vai trò | File |
|---|---|
| Integration owner (nền tảng và tích hợp) | `tokens.mjs`, `theme.schema.json`, `charts.mjs`, `render-shared.mjs`, `blocks.mjs`, `render-template.mjs`, `library.mjs`, `catalog.json`, `sources.json`, `preview.schema.json`, `patterns/**`, `select-patterns.mjs`, `selection.mjs`, `interaction.mjs`, `styles.mjs`, `styles-expanded.mjs`, `render-pattern.mjs`, `render-expanded.mjs`, `gallery.mjs`, `thumbnails.mjs`, `capture-thumbnails.mjs`, `thumbnails/**`, `advisor.mjs`, `handoff-package.mjs`, `README.md`, `thumbnails.md`, `compose-preview.mjs`, `examples/**`, `sample-content.json`, `pattern.schema.json`, `licenses/**`; `_refs/adlc/visual-companion/screen.mjs`, `_refs/adlc/visual-companion/renderer.mjs`, `_refs/adlc/static-visual-composer.mjs`; `_refs/shared/design-handoff.mjs`, `_refs/shared/artifact-paths.mjs` cùng consumer luật đường dẫn (`cleanup-engine`, `artifact-lifecycle`) và test của chúng; `_refs/design/frontend-design.md`, `_refs/design/uiux/catalog.json`, `_refs/design/uiux/index.md`; `skills/**`, mirror, `package.json`, `.sdcorejs/docs/**`; các test `design-visual-library`, `design-visual-browser`, `design-handoff-contract`, `design-thumbnails`, cùng test nền tảng mới |
| Theme | `themes/v2/*.json`, `catalog/themes.json`, `brand-tokens.mjs`, `test/e2e/design-themes.test.mjs` |
| Ops | `blocks-ops.mjs`, `styles-ops.mjs`, `catalog/ops.json`, `content-packs/domains/**`, `test/e2e/design-ops-templates.test.mjs` |
| Dashboard | `blocks-dashboard.mjs`, `styles-dashboard.mjs`, `catalog/dashboard.json`, `content-packs/dashboards/**`, `_refs/design/uiux/charts.md`, `_refs/design/uiux/dashboards.md`, `test/e2e/design-dashboard-templates.test.mjs` |
| Landing | `blocks-web.mjs`, `styles-web.mjs`, `catalog/web.json`, `content-packs/web/**`, `_refs/design/uiux/public-web.md`, `test/e2e/design-landing-templates.test.mjs` |
| Review | `_refs/shared/design-review.mjs`, `_refs/shared/review-design-rubric.md`; phần v2 của `_refs/shared/review-contract.mjs`; profile trong `_refs/shared/visual-craft.mjs`; `_refs/shared/review-design.md`, `_refs/shared/review-visual-craft.md`, `_refs/shared/review-workflow.md`; section profile mới trong `_refs/design/uiux/craft.md`; `test/e2e/design-review-v2.test.mjs` |
| Benchmark | `authoring/evals/design-review-benchmark/**`, `test/e2e/design-review-benchmark.test.mjs` |

Cần entry mới trong `sources.json` (ví dụ nguồn in-house cho theme) thì tác giả yêu cầu, integration owner thêm.

## 5. Invariants và nghĩa vụ xác minh

- **INV-001 · Preview offline:** HTML tự chứa, tất định, không request mạng, giữ CSP. Kiểm bằng test browser (0 request) và so byte giữa hai lần render.
- **INV-002 · Không phải approval:** preview, selection, đề xuất và điểm không bao giờ là approval. Kiểm bằng test visual-offer, design-handoff, selection và advisor.
- **INV-003 · Tương thích input:** input preview, selection, handoff và finding v1 hiện có vẫn validate và render. Preview đã ghi có thể stale theo luật revision hiện có; hành vi đó không đổi.
- **INV-004 · Source tiếng Anh:** kiểm bằng text hygiene và check skill.
- **INV-005 · Contrast:** mọi theme ở mọi mode trên mọi profile đạt sàn contrast. Kiểm bằng `checkThemeContrast`.
- **INV-006 · Review không cho đạt khi chưa kiểm chứng:** review chỉ đọc; dimension bắt buộc chưa kiểm chứng không bao giờ cho verdict đạt.
- **INV-007 · Budget router:** router `sdcorejs-design` nhỏ hơn hẳn 8192 byte (hiện 8115). Thay đổi router phải gần như không tăng kích thước; ưu tiên thay câu thay cho thêm câu.

Nghĩa vụ xác minh VAL-001 đến VAL-016 nằm trong block `architecture_context` bên dưới.

## 6. Tương thích, merge và rollback

- **Bổ sung, không phá vỡ:** mọi PC là bổ sung. Đường cũ (pattern, theme v1, screen v2, selection pattern, finding v1, thumbnail index v1, `scoreCraft`) giữ nguyên.
- **Thumbnail:** library revision đổi qua digest hiện có, nên thumbnail được chụp lại ở mỗi lần tích hợp.
- **Merge:** mỗi vai trò ghi trong vùng file riêng (mục 4), nên fan-in không xung đột. File dùng chung chỉ integration owner sửa.
- **Rollback:** theo commit phase; lùi wave tác giả bằng cách khôi phục stub (B-006).

## 7. Kết quả review architecture độc lập

- **Hình thức:** một reviewer độc lập, chỉ đọc, chạy trên bản draft trước khi sửa và đối chiếu với code hiện tại.
- **Kết quả:** fail, với 3 blocker, 14 important và 4 minor.
- **Blocker:**
  - F-01 — preview template mới không select hoặc bàn giao được. Sửa bằng PC-012.
  - F-02 — state chưa đóng băng. Sửa bằng PC-011.
  - F-03 — review và benchmark không khớp được với nhau. Sửa bằng PC-008 và PC-010.
- **Important:**
  - F-04 — PC-008.
  - F-05, F-06, F-17 — PC-001 và mục 2a.
  - F-07 — PC-009.
  - F-08 — PC-002.
  - F-09 — PC-003 và PC-011.
  - F-10 — mục 3 và B-006.
  - F-11 — mục 4.
  - F-12 — PC-002 và PC-005.
  - F-13 — PC-013.
  - F-14 — INV-007.
  - F-15 — B-004.
  - F-16 — VAL-011 đến VAL-016.
- **Minor:**
  - F-18 — PC-010.
  - F-19 — B-002.
  - F-20 — INV-003.
  - F-21 — PC-007, INV-002 và mục 3.
- **Vòng 2 (review lại bản sửa):** pass, 0 blocker. Còn 5 finding cũ xử lý dở và 10 issue mới (6 important, 4 minor):
  - N-01, N-05 — PC-005: preview ghi vào `wireframes`, dữ liệu gói dùng category `package` 3 cấp.
  - N-02 — PC-012 và mục 3: visual companion.
  - N-03, N-04 — PC-008: finding v2 = uiux v1 cộng trường v2; trường `target` riêng.
  - N-06 — PC-013: `index-v2.json` riêng.
  - N-07, N-10 — PC-009.
  - N-08 — PC-007.
  - N-09 — PC-005, PC-006 và PC-012.
  - Phần dở của F-09 — PC-011 (helper) và PC-002 (label).
  - Phần dở của F-11 — mục 4.
  - Minor F-05, F-08 — PC-001, PC-002.
- **Vòng 3:** pass, 0 blocker. Mọi item vòng 2 đã xử lý.
- **Issue mới vòng 3:**
  - N-11 (important) — content cho template cũ. Sửa ở PC-004 và PC-005.
  - N-12 (minor) — `SHARED_LABELS` và luật locale. Sửa ở PC-011.
  - N-13 (minor) — thư mục `thumbnails/v2/` và bước chép sau khi chụp. Sửa ở PC-013.
- **Làm rõ:** `theme_id: 'project'` cho delegate cũ (PC-005), và danh sách đủ các consumer luật đường dẫn (PC-005).
- **Vòng 4 (kiểm phần sửa vòng 3):** pass, 0 blocker, 0 important.
- **Sau vòng 4:** áp 2 làm rõ minor do reviewer nêu (`file` v2 resolve theo `thumbnails/v2/`; ánh xạ font stack v2 về token `font` cũ). Hai làm rõ này chỉ được owner tự kiểm, không qua reviewer.
- **Trạng thái:** mọi finding của bốn vòng đã xử lý; không còn blocker.

<details>
<summary>architecture_context</summary>

```yaml
architecture_context:
  schema_version: 1
  source: sdcorejs-architecture
  contract_id: design-system-upgrade-20261219
  requirement_id: R-001
  approved_spec_reference:
    repository_id: github.com/sdcorejs/sdcorejs-agent
    artifact_id: spec-design-system-upgrade-20261219-r1
    artifact_kind: spec
    revision: 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88
    approval_hash: sha256:v1:e0b8853d917a43b79c2ff7035f4d3eed229af599553d49331a28ce104818387e
  approved_architecture_path: ""
  approved_architecture_hash: ""
  owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  owner_module_id: null
  execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
  integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  trigger:
    required: true
    signals: [conflicting-independent-unit-decisions, integration-owner-dependency-direction, public-api-contract]
    rationale: Public schemas for theme v2, block and template composition, design.json and DTCG export and finding contract v2 change; four independent authors must share tokens, blocks and charts; the foundation must freeze before fan-out.
  invariants:
    - id: INV-001
      statement: Previews are self-contained and deterministic, make no network request and keep the CSP-hashed script; theme, mode and state switch by attributes.
      scope: visual-library renderers, charts, handoff package and selection
      owner: integration owner
      rationale: Offline deterministic previews are the basis for thumbnails, hashes and handoff identity.
      verification_method: Browser test records zero requests; rendering the same design twice yields identical bytes.
      requirement_refs: [R-004, R-011, R-013]
      decision_refs: [D-002, D-007]
    - id: INV-002
      statement: A preview, selection, advisor recommendation or score is design feedback and never approval.
      scope: advisor, screen v2 design previews, selection, handoff and review scoring
      owner: integration owner
      rationale: Approval gates stay with the user.
      verification_method: visual-offer, design-handoff, selection and advisor tests assert design-feedback-only authority.
      requirement_refs: [R-010, R-011, R-015]
      decision_refs: [D-011]
    - id: INV-003
      statement: Existing preview inputs, selections, handoffs and v1 review findings still validate and render; recorded previews may become stale under the unchanged revision rule.
      scope: library.mjs, render-pattern.mjs, screen.mjs, renderer.mjs, static-visual-composer.mjs, selection.mjs, design-handoff.mjs, artifact-paths.mjs, thumbnails.mjs and review-contract.mjs
      owner: integration owner
      rationale: Consumers and recorded inputs depend on the current contracts.
      verification_method: Existing design-visual-library, design-handoff-contract, design-thumbnails, visual-companion, artifact-path, cleanup, review-contract, visual-craft and uiux suites pass unchanged.
      requirement_refs: [R-016, R-020]
      decision_refs: [D-001]
    - id: INV-004
      statement: Skill and reference source stays English only and locale neutral.
      scope: skills/** and _refs/**
      owner: integration owner
      rationale: Pack source language rule.
      verification_method: Text hygiene and skill checks in the repository suite.
      requirement_refs: [R-020]
      decision_refs: [D-008]
    - id: INV-005
      statement: Every theme in every mode on every profile meets the contrast floor.
      scope: themes, tokens.mjs and brand-tokens.mjs
      owner: theme author
      rationale: Expressiveness never relaxes accessibility.
      verification_method: checkThemeContrast runs on every theme, mode and derived theme in unit tests.
      requirement_refs: [R-002, R-014]
      decision_refs: [D-003]
    - id: INV-006
      statement: Review stays read-only and an unverified required dimension never yields a passing verdict.
      scope: design-review.mjs, visual-craft.mjs and review-contract.mjs
      owner: review author
      rationale: Unverified content must never be graded as passing.
      verification_method: scoreDesignReview and scoreCraftEvidence tests with NOT RUN dimensions and missing provenance.
      requirement_refs: [R-015, R-016]
      decision_refs: [D-005]
    - id: INV-007
      statement: The sdcorejs-design router stays strictly below 8192 bytes.
      scope: skills/tracks/design/sdcorejs-design.md
      owner: integration owner
      rationale: The router budget is a tested repository constraint with 77 bytes of headroom.
      verification_method: Existing design-handoff-contract budget test.
      requirement_refs: [R-020]
      decision_refs: [D-008]
  boundaries:
    - id: B-001
      statement: Profile block modules are additive; they never import each other or patch legacy renderers, and only blocks.mjs imports them.
      invariant_refs: [INV-003]
    - id: B-002
      statement: New modules use CSS variables and carry no color, font-size or shadow literals except the frozen container breakpoints; legacy literals stay.
      invariant_refs: [INV-005]
    - id: B-003
      statement: Previews stay single self-contained HTML documents with the current CSP; theme, mode and state switch by attributes on the frame.
      invariant_refs: [INV-001]
    - id: B-004
      statement: Advisor code, the deterministic benchmark runner and CI never call a model; the optional live harness is a separate explicitly authorized script reported separately.
      invariant_refs: [INV-002, INV-006]
    - id: B-005
      statement: Selections, previews, recommendations and scores carry design-feedback-only authority.
      invariant_refs: [INV-002]
    - id: B-006
      statement: The foundation depends only on frozen export shapes of author files, provided as stubs; rolling back an author wave restores the stubs.
      invariant_refs: [INV-003]
  dependency_directions:
    - from: blocks-ops.mjs, blocks-dashboard.mjs and blocks-web.mjs
      to: render-shared.mjs and charts.mjs
      rationale: Authors reuse shared primitives and charts only.
      invariant_refs: [INV-003, INV-005]
    - from: blocks.mjs
      to: blocks-ops.mjs, blocks-dashboard.mjs and blocks-web.mjs
      rationale: The foundation registry is the single wiring point.
      invariant_refs: [INV-003]
    - from: render-template.mjs
      to: library.mjs, blocks.mjs, tokens.mjs and styles-<profile>.mjs
      rationale: One renderer composes catalog, blocks, tokens and styles.
      invariant_refs: [INV-001]
    - from: advisor.mjs, handoff-package.mjs, selection.mjs, gallery.mjs and thumbnails.mjs
      to: render-template.mjs, library.mjs, tokens.mjs and brand-tokens.mjs
      rationale: Advice, handoff, selection, gallery and thumbnails share one renderer and token authority.
      invariant_refs: [INV-001, INV-002, INV-003]
    - from: visual companion renderer.mjs and static-visual-composer.mjs
      to: render-template.mjs and thumbnails.mjs
      rationale: Comparison screens embed design options as scoped fragments; only screen.mjs stays free of block renderers.
      invariant_refs: [INV-001, INV-002]
    - from: design-review-benchmark runner
      to: render-template.mjs, visual-craft.mjs, design-review.mjs and review-contract.mjs
      rationale: The benchmark measures the shipped detectors and contracts.
      invariant_refs: [INV-006]
  data_state_owners:
    - subject: token core, charts, shared primitives, block registry, template renderer, catalog loader, selection, screen kinds, handoff package, thumbnails and package persistence
      owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      owner_path: _refs/design/visual-library/ foundation files, _refs/adlc/visual-companion/{screen,renderer}.mjs, _refs/adlc/static-visual-composer.mjs, _refs/shared/design-handoff.mjs, _refs/shared/artifact-paths.mjs and its path-rule consumers
      invariant_refs: [INV-001, INV-002, INV-003]
    - subject: directional themes, theme catalog fragment and brand derivation
      owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      owner_path: _refs/design/visual-library/themes/v2/, catalog/themes.json and brand-tokens.mjs
      invariant_refs: [INV-005]
    - subject: ops, dashboard and web blocks, styles, catalog fragments, content packs and surface guidance
      owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      owner_path: _refs/design/visual-library/{blocks,styles}-<profile>.mjs, catalog/<profile>.json, content-packs/ and _refs/design/uiux/{charts,dashboards,public-web}.md
      invariant_refs: [INV-003, INV-005]
    - subject: design review rubric, finding contract v2, craft profiles and review guidance
      owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      owner_path: _refs/shared/{design-review.mjs,review-design-rubric.md,review-contract.mjs,visual-craft.mjs,review-design.md,review-visual-craft.md,review-workflow.md}
      invariant_refs: [INV-006]
    - subject: benchmark corpus, labels, baseline adapter, baseline and runner
      owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      owner_path: authoring/evals/design-review-benchmark/
      invariant_refs: [INV-006]
  public_contracts:
    - id: PC-001
      kind: api
      statement: Theme schema v2 with frozen ids and per-profile defaults; tokens.mjs exports THEME_TOKEN_GROUPS, validateTheme, upgradeTheme, resolveTheme, themeCssVariables, exportTokens, contrastRatio, checkThemeContrast, themeDistance and themeCraftScale; brand-tokens.mjs exports deriveTheme and importTokens; the frozen CSS variable list with data-mode and data-theme switching.
      owner: integration owner (tokens.mjs) and theme author (themes, brand-tokens.mjs)
      compatibility: Legacy themes, loadTheme, catalog.themes and the thirteen accepted token keys are unchanged; legacy variable names are kept; v1 themes upgrade with background-aware defaults through loadThemeV2.
      migration: None.
      invariant_refs: [INV-003, INV-005]
    - id: PC-002
      kind: data-model
      statement: Catalog fragments per profile plus a themes fragment, template and block schemas, id prefixes, frozen domain, job and layout_family vocabularies with a legacy mapping, and the profile to surface mapping.
      owner: integration owner
      compatibility: catalog.json and legacy loaders are unchanged; duplicate ids across sources fail; block ids validate from fragments.
      migration: None; fragments are additive.
      invariant_refs: [INV-003]
    - id: PC-003
      kind: api
      statement: charts.mjs renderChart with a required id for kpi, line, area, bar, grouped-bar, stacked-bar, histogram, donut and funnel, producing accessible SVG, caption and data table with chart palette variables.
      owner: integration owner
      compatibility: New module imported directly by blocks.
      migration: None.
      invariant_refs: [INV-001]
    - id: PC-004
      kind: data-model
      statement: Content packs under content-packs/domains, dashboards and web bind screens to templates and variants with fictional English content, region-keyed for new templates and pattern-keyed for legacy templates.
      owner: ops, dashboard and landing authors
      compatibility: sample-content.json stays for legacy patterns; legacy-bound content validates through validatePatternPreview.
      migration: None.
      invariant_refs: [INV-004]
    - id: PC-005
      kind: data-model
      statement: design.json schema version 1, renderDesignDocument, renderDesignFragment, legacy delegation through renderPatternDocument, buildHandoffPackage, the preview written to the existing wireframe category and five data files under a three-level package category .sdcorejs/design/packages/<feature>/<screen>/<fixed file>.
      owner: integration owner
      compatibility: Handoff binds the wireframe copy of the preview through the unchanged html editable_source rule; optional package_refs validate the data files; component-map rows use the existing component_mapping shape; existing categories keep the two-level rule and path-rule consumers are updated with their tests.
      migration: None.
      invariant_refs: [INV-001, INV-002, INV-003]
    - id: PC-006
      kind: api
      statement: advisor.mjs recommendDesignOptions with vocabulary-bound intents, options carrying pros, cons, best_when, tradeoff, distinctness and a full design, a reasoned recommendation or clarifying questions, and toComparisonScreen.
      owner: integration owner
      compatibility: New module producing screen v2 with the additive design preview kind.
      migration: None.
      invariant_refs: [INV-002]
    - id: PC-007
      kind: api
      statement: design-review.mjs DESIGN_REVIEW_DIMENSIONS, DESIGN_REVIEW_PROFILES and scoreDesignReview with not-verified, rework, polish and pass verdicts in that precedence.
      owner: review author
      compatibility: New module.
      migration: None.
      invariant_refs: [INV-006]
    - id: PC-008
      kind: api
      statement: Finding contract v2 is a complete v1 uiux finding (uiux classification, evidence_kind, rule_id, verification, limitation, consistency fields for convention) plus finding_version 2, id, rubric_dimension, target grammar, evidence with named viewport and state, verification status and a repository or external subject.
      owner: review author
      compatibility: v2 fields validate first, then the durable check with an external-subject exception for repository_id, then the unchanged uiux and consistency paths; findings without finding_version keep the v1 path; external subjects are not repairable.
      migration: None.
      invariant_refs: [INV-003, INV-006]
    - id: PC-009
      kind: api
      statement: visual-craft.mjs CRAFT_SURFACE_PROFILES with the frozen expressiveness flag mapping for web and scoreCraftEvidence taking a theme scale and returning not-run without capture provenance.
      owner: review author
      compatibility: scoreCraft, combineCraftScore, existing constants and the UX-CRAFT rule lines keep their signatures, values and text.
      migration: None.
      invariant_refs: [INV-003, INV-005, INV-006]
    - id: PC-010
      kind: data-model
      statement: Benchmark case.json with class, profile, input, viewports, states and labels keyed by rubric_dimension, rule_id and target, the match rule, expected outcomes per class and a baseline bound to corpus and baseline-adapter hashes.
      owner: benchmark author
      compatibility: The earlier design-review eval stays.
      migration: None.
      invariant_refs: [INV-006]
    - id: PC-011
      kind: api
      statement: Frozen base and modifier state ids, the template and block state rule, attribute-toggled modifier markup, the pure block renderer signature with ctx, JSON-pointer bind into region-keyed content, fragment-declared optional template labels, the frozen render-shared helper list including the drill-down dataTable with foundation SHARED_LABELS, the locale completeness rule and the legacy container breakpoints.
      owner: integration owner
      compatibility: Legacy states, PREVIEW_LABELS and breakpoints are unchanged.
      migration: None.
      invariant_refs: [INV-001, INV-003]
    - id: PC-012
      kind: api
      statement: Screen v2 gains the design preview kind and pros, cons and distinctness option keys; design previews always yield design selection entries hashed from renderDesignDocument; design-handoff accepts design and pattern entries; the visual companion embeds design options as scoped fragments without a new script hash.
      owner: integration owner
      compatibility: Existing preview kinds, option keys and pattern selection entries are unchanged.
      migration: None.
      invariant_refs: [INV-002, INV-003]
    - id: PC-013
      kind: data-model
      statement: A separate thumbnails/index-v2.json with PNGs under thumbnails/v2 keyed by template, variant and theme with v1 integrity fields and up to 512 entries, a catalog-v2 capture mode and per-option fallback only for screens with design previews.
      owner: integration owner
      compatibility: index.json v1, its reader, its 64-entry cap, the capture contract and whole-screen fallback for pattern-only screens stay.
      migration: None; thumbnails are recaptured per integration.
      invariant_refs: [INV-001, INV-003]
  security_trust_boundaries: []
  cross_repository_integration: []
  adopted_decision_refs: [D-001, D-002, D-003, D-005, D-007, D-008, D-009, D-010, D-011]
  deferred_decision_refs: []
  assumption_refs: [A-001, A-002, A-004]
  validation_obligations:
    - id: VAL-001
      expected_proof: Theme schema, upgrade of every legacy theme, contrast in every mode, themeDistance predicate and themeCraftScale unit tests.
      owner: theme and token tests
      acceptance_criterion_refs: [AC-001, AC-002]
      invariant_refs: [INV-005]
    - id: VAL-002
      expected_proof: deriveTheme and importTokens tests with valid, low-contrast and invalid inputs.
      owner: theme tests
      acceptance_criterion_refs: [AC-003]
      invariant_refs: [INV-005]
    - id: VAL-003
      expected_proof: Catalog fragment merge, duplicate id rejection, vocabulary and template-to-block reference tests, plus legacy pattern rendering.
      owner: design library tests
      acceptance_criterion_refs: [AC-005, AC-024]
      invariant_refs: [INV-003]
    - id: VAL-004
      expected_proof: Chart geometry, determinism, unique ids and accessibility tests for every chart type.
      owner: chart tests
      acceptance_criterion_refs: [AC-006]
      invariant_refs: [INV-001]
    - id: VAL-005
      expected_proof: Browser render of every template and state at 1440, 768 and 390 px with zero requests, no overflow, attribute theme switching and craft profile scores, reported NOT RUN without a browser.
      owner: design browser test
      acceptance_criterion_refs: [AC-004, AC-014, AC-015]
      invariant_refs: [INV-001, INV-005]
    - id: VAL-006
      expected_proof: Advisor tests over at least twelve briefs for distinctness, determinism, reasoned recommendation, clarification and comparison screen validity.
      owner: advisor tests
      acceptance_criterion_refs: [AC-011]
      invariant_refs: [INV-002]
    - id: VAL-007
      expected_proof: Handoff package tests for DTCG validity, byte-identical regeneration, hash change after edits, wireframe binding, three-level package paths, design selection entries including legacy templates and acceptance by design-handoff.mjs.
      owner: handoff package tests
      acceptance_criterion_refs: [AC-012]
      invariant_refs: [INV-001, INV-002, INV-003]
    - id: VAL-008
      expected_proof: scoreDesignReview, scoreCraftEvidence and finding v2 tests including NOT RUN, missing provenance, external subjects, unchanged uiux checks and legacy v1 fixtures.
      owner: review tests
      acceptance_criterion_refs: [AC-016, AC-017, AC-018]
      invariant_refs: [INV-003, INV-006]
    - id: VAL-009
      expected_proof: Benchmark test that checks corpus and adapter hashes, recomputes current results with the match rule and enforces recall and false-positive thresholds in CI.
      owner: benchmark test
      acceptance_criterion_refs: [AC-019]
      invariant_refs: [INV-006]
    - id: VAL-010
      expected_proof: Import and literal scans of new modules, the router budget test, text hygiene and skill checks.
      owner: integration owner
      acceptance_criterion_refs: [AC-022]
      invariant_refs: [INV-003, INV-004, INV-005, INV-007]
    - id: VAL-011
      expected_proof: Ops template tests render every new ops template with its base states and declared modifiers.
      owner: ops tests
      acceptance_criterion_refs: [AC-007]
      invariant_refs: [INV-001]
    - id: VAL-012
      expected_proof: Content pack tests check five domain packs with at least four bound screens, no placeholders and consistent record ids.
      owner: ops tests
      acceptance_criterion_refs: [AC-008]
      invariant_refs: [INV-004]
    - id: VAL-013
      expected_proof: Dashboard tests check nine dashboard packs for KPI, trend, comparison, distribution, attention with next action, filters, drill-down and funnel where required.
      owner: dashboard tests
      acceptance_criterion_refs: [AC-009]
      invariant_refs: [INV-001]
    - id: VAL-014
      expected_proof: Landing tests check fourteen sections and nine pages composed only from sections with one primary and one repeated call to action.
      owner: landing tests
      acceptance_criterion_refs: [AC-010]
      invariant_refs: [INV-001]
    - id: VAL-015
      expected_proof: A consistency test walks every template and variant for renderer, gallery entry, filters and a current index-v2.json entry, while index.json v1 and its tests stay valid.
      owner: integration owner
      acceptance_criterion_refs: [AC-013]
      invariant_refs: [INV-001, INV-003]
    - id: VAL-016
      expected_proof: A document test checks the coverage matrix has a before and after row with a template link for every requested need.
      owner: integration owner
      acceptance_criterion_refs: [AC-020]
      invariant_refs: [INV-004]
  profile_sections:
    frontend_architecture_ref: null
    agent_architecture_ref: null
  change_control:
    revision: 1
    supersedes: null
```

</details>

## Authority and review provenance

- Approval: User selected option 1 'Duyệt' (Approve) in the architecture approval question on 2026-12-19 after a chat summary of this draft revision. Source `explicit-user-choice`; reviewed draft `.sdcorejs/docs/architecture/2026-12-19-01-10-design-system-upgrade-architecture.md@sha256:f73f55a2381c252a2ccd968b77e5037aac29b58d1729b1d13123aa19e2ddb319`.
- Review: four independent read-only review rounds on revisions of this draft (round 1 fail with 3 blockers, rounds 2-4 pass); two final minor clarifications were owner self-checked only.
- Validation: `architecture-contract` CLI valid with the approved path/hash filled; text hygiene passed.

## Skill provenance

sdcorejs-architecture (review rounds 4; authority: explicit-user-choice)
