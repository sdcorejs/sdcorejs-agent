# Plan - Nâng cấp design system cho sdcorejs-design

`draft` · revision 1 · 21 tasks · 5 phases · workflow · spec `.sdcorejs/specs/workflow/2026-12-19-00-37-design-system-upgrade.md` · architecture `.sdcorejs/architecture/workflow/2026-12-19-01-10-design-system-upgrade.md`

> [!IMPORTANT]
> **Cần duyệt riêng trước khi chạy:** sửa `package.json` ở TASK-017, chỉ thêm các file test design mới vào script `test:e2e:design-library`, `test:e2e:uiux` và `test:e2e:repository`, cùng script `test:e2e:design-benchmark`. Không thêm dependency, không đổi phiên bản, không đụng lockfile.

## Scope
Thực hiện spec `spec-design-system-upgrade-20261219-r1` theo architecture `architecture-design-system-upgrade-20261219-r1` (PC-001..PC-013, B-001..B-006, INV-001..INV-007):
- nền tảng token theme v2, chart, helper dùng chung và catalog v2;
- 9 theme theo hướng cùng tuỳ biến brand; block, template và content pack cho ops, dashboard và landing;
- composition, advisor, selection/companion, gói bàn giao chỉnh sửa được, gallery và thumbnail v2;
- rubric review v2, finding v2, craft theo surface và benchmark tất định;
- ma trận coverage, review độc lập có sửa và review lại, hồ sơ bằng chứng.

Pattern, theme, finding, selection và thumbnail cũ giữ nguyên hành vi (INV-003). Không skill mới, không dependency mới.

## Execution context
- Track `workflow` · target root kind `sdcorejs-agent-authoring-repo` · stack profile `markdown-skill-pack` · owner, host và integration owner `github.com/sdcorejs/sdcorejs-agent`.
- Worktree `sdcorejs-agent-design-upgrade`, branch `feat/design-system-upgrade`, base `35917d36fa9b67ca56dd0bcf8c1f00a61fabda88`.
- Gate architecture `required`; parent là architecture đã duyệt (`sha256:v1:b3228491995daf9f7e28888173ce457210e872f0dc44b02b915a087c3851a3a7`).
- Coverage approach: TDD cho module logic, post-hoc cho block, template và render (D-006).
- Execution policy `parallel-preferred`. Wave song song tính từ dependency: 1: TASK-001 · 2: TASK-002 · 3: TASK-003 · 4: TASK-004, TASK-005, TASK-006, TASK-007, TASK-008 · 5: TASK-009 · 6: TASK-013, TASK-015, TASK-016 · 7: TASK-010, TASK-014 · 8: TASK-011, TASK-012 · 9: TASK-017 · 10: TASK-018 · 11: TASK-019 · 12: TASK-020 · 13: TASK-021.
  - Phase 2 là 5 worker tươi theo vai trò Theme, Ops, Dashboard, Landing, Review.
  - Phase 3, sau composition (TASK-009): gallery/browser, benchmark (vai trò Benchmark) và coverage chạy song song; tiếp theo selection/companion cùng thumbnail; rồi advisor và handoff.
  - Mỗi unit qua review Stage A (hợp đồng) và Stage B (chất lượng) trước fan-in.
- Worker không chạy lệnh git, không sửa `package.json` hay mirror, không chạm file ngoài vùng của mình. Cần thêm từ vựng hay nguồn thì báo integration owner.
- Thứ tự phụ thuộc lúc load: nền tảng không import file của tác giả. `library.mjs` chỉ đọc fragment khi được gọi; `blocks.mjs` và `render-template.mjs` được tạo ở phase 3, sau khi module của tác giả đã có. Nhờ vậy mỗi phase kiểm và commit độc lập được.
- Preflight trước khi sửa: `git status --short`, diffstat staged/unstaged, file untracked, branch, HEAD. Lúc lập plan chỉ có các file `.sdcorejs` của spec, architecture và plan này đang untracked.

## Merge và rollback
- Mỗi phase kết thúc bằng cổng kiểm của phase đó: các test tập trung, các suite hiện có bị ảnh hưởng, `npm run sync:skills`, `npm run check:skills`, `npm run check:text-hygiene`. Sau đó một commit đã kiểm chứng trên `feat/design-system-upgrade` (D-004).
- Phase 3 chỉ commit khi chạy được browser và chụp thumbnail; `NOT RUN` chặn commit đó.
- Không push, không PR nếu người dùng chưa đồng ý.
- Rollback = revert commit của phase; không có migration.

## Tasks

### Phase 1 - Nền tảng (integration owner, tuần tự)
1. TASK-001 · integration · CREATE `_refs/design/visual-library/tokens.mjs`, `_refs/design/visual-library/theme.schema.json`, `_refs/design/visual-library/licenses/sdcorejs-agent.txt`, `test/e2e/design-tokens.test.mjs`, EDIT `_refs/design/visual-library/sources.json` - TDD: viết `design-tokens.test.mjs` trước. `tokens.mjs` pure, không import, theo PC-001: `THEME_TOKEN_GROUPS`, `validateTheme`, `upgradeTheme` (6 theme cũ giữ màu, nền tối nhận status palette tối), `resolveTheme`, `themeCssVariables` (đủ danh sách biến PC-001, `data-mode`), `exportTokens` dtcg/css, `contrastRatio`, `checkThemeContrast`, `themeDistance` theo bảng 2a, `themeCraftScale`. `theme.schema.json` cho theme v2. EDIT `sources.json`: thêm entry `sdcorejs-agent-in-house` tại `35917d36…` có sha256 và license `licenses/sdcorejs-agent.txt`, qua `validateLibrary`. [AC-001]
2. TASK-002 · integration · CREATE `_refs/design/visual-library/charts.mjs`, `test/e2e/design-charts.test.mjs` (sau TASK-001) - TDD: `renderChart(spec)` pure theo PC-003 cho `kpi | line | area | bar | grouped-bar | stacked-bar | histogram | donut | funnel`: `<figure>` có SVG `role="img"` + `aria-labelledby`, `<title>`, `<desc>`, nhãn trực tiếp, `<figcaption>` có đơn vị và kỳ, bảng dữ liệu thay thế; hình học tỉ lệ đúng; màu chỉ `var(--pp-chart-…)`; làm tròn cố định, không `Date`/random; input sai ném `TypeError`. [AC-006]
3. TASK-003 · integration · CREATE `_refs/design/visual-library/render-shared.mjs`, `test/e2e/design-foundation.test.mjs`, EDIT `_refs/design/visual-library/library.mjs` (sau TASK-001, TASK-002) - `render-shared.mjs` (PC-011): đúng danh sách helper đóng băng (`escapeText`, `button`, `badge`, `sectionHeader`, `emptyHint`, `filterBar`, `dateRange`, `pagination`, `dataTable` có `drill` và ≤ 3 row action, `kpiTile`, `timelineItem`, `avatarInitials`), `SHARED_LABELS`, CSS state `[data-when-modifier]`/`data-modifiers`; không import `library.mjs`. EDIT `library.mjs` (PC-002, PC-004, PC-005): từ vựng đóng băng, bảng `layout_family` cho pattern cũ, profile→surface, `validateCatalogFragment`/`validateTemplate`/`validateBlock`/`validateContentPack`/`validateDesign`, gộp fragment theo thứ tự cố định và báo trùng id, `loadCatalogV2()` đọc fragment lười (không đọc lúc import), `TEMPLATE_LABELS`, `loadThemeV2`, pattern cũ thành template `legacy_pattern`. Test dùng fragment fixture, không phụ thuộc file của tác giả; `npm run test:e2e:design-library` vẫn xanh. [AC-005, AC-024]

### Phase 2 - Tác giả song song (Theme, Ops, Dashboard, Landing, Review)
4. TASK-004 · Theme · CREATE `_refs/design/visual-library/themes/v2`, `_refs/design/visual-library/catalog/themes.json`, `_refs/design/visual-library/brand-tokens.mjs`, `test/e2e/design-themes.test.mjs` (sau TASK-001, TASK-003) - 9 theme v2 (`enterprise`, `minimal`, `modern-saas`, `premium`, `editorial`, `creative`, `dark`, `high-contrast`, `data-dense`), font stack hệ thống, mỗi cặp `themeDistance ≥ 4`, chữ đạt 4.5:1 và `high-contrast` đạt 7:1 ở mọi mode khai báo, palette chart đủ cỡ, `expressiveness` chỉ bật ở theme có chủ đích. Fragment `catalog/themes.json`. TDD `brand-tokens.mjs` (chỉ import `tokens.mjs`): `deriveTheme`, `importTokens` dtcg/css trả `adjustments[]`/`unknown[]`, giá trị sai ném `TypeError`. [AC-002, AC-003]
5. TASK-005 · Ops · CREATE `_refs/design/visual-library/blocks-ops.mjs`, `_refs/design/visual-library/styles-ops.mjs`, `_refs/design/visual-library/catalog/ops.json`, `_refs/design/visual-library/content-packs/domains`, `test/e2e/design-ops-templates.test.mjs` (sau TASK-003) - Block `blk-op-*` và template mới: approval, workflow timeline, task management, `op-work-queue`, calendar/scheduling, `op-kanban`, notifications, audit history, roles & permissions (CRUD, master-detail, form, wizard, drawer, settings, hierarchy dùng pattern cũ qua binding `legacy_pattern`). Mỗi template khai báo state base + modifier theo PC-011. 5 pack `pack-crm|erp|hrm|sales|inventory`, mỗi pack ≥ 4 screen, dữ liệu hư cấu tiếng Anh, mã bản ghi nhất quán. Chỉ CSS variable (B-002), không import block khác (B-001). Test: render block pure + escape, modifier khai báo đủ, fragment và pack qua validator của `library.mjs`, không placeholder. [AC-007, AC-008]
6. TASK-006 · Dashboard · CREATE `_refs/design/visual-library/blocks-dashboard.mjs`, `_refs/design/visual-library/styles-dashboard.mjs`, `_refs/design/visual-library/catalog/dashboard.json`, `_refs/design/visual-library/content-packs/dashboards`, `_refs/design/uiux/dashboards.md`, `test/e2e/design-dashboard-templates.test.mjs`, EDIT `_refs/design/uiux/charts.md` (sau TASK-002, TASK-003) - Layout `dash-grid`, `dash-narrative`, `dash-monitor` cùng block `blk-dash-*` và 9 pack dashboard (executive, analytics, operations, sales, finance, inventory, customer, project, performance). Mỗi dashboard có KPI kèm kỳ và so sánh, trend, comparison, distribution, danh sách cần chú ý kèm hành động kế tiếp, filter, drill-down (`dataTable` có `drill`) và funnel khi phù hợp; đơn vị và baseline có nhãn. Viết `uiux/dashboards.md`, bổ sung `uiux/charts.md`. Test: block và pack đáp ứng checklist đọc dữ liệu → phát hiện → hành động. [AC-009]
7. TASK-007 · Landing · CREATE `_refs/design/visual-library/blocks-web.mjs`, `_refs/design/visual-library/styles-web.mjs`, `_refs/design/visual-library/catalog/web.json`, `_refs/design/visual-library/content-packs/web`, `test/e2e/design-landing-templates.test.mjs`, EDIT `_refs/design/uiux/public-web.md` (sau TASK-003) - Thư viện section `blk-web-*` (hero, logo strip, features, how it works, stats, testimonials, case study, pricing, comparison, FAQ, CTA band, contact/lead form, product grid, portfolio grid, footer) và 9 trang `web-page-<type>` (SaaS, product, corporate, agency, service, e-commerce, portfolio, campaign, lead generation). Một CTA chính trong first viewport, CTA lặp lại, có pricing/testimonials/FAQ/contact; độ phô diễn chỉ theo cờ của theme. Bổ sung `uiux/public-web.md`. Test: thứ tự section và luật CTA của mỗi trang, fragment/pack hợp lệ. [AC-010]
8. TASK-008 · Review · CREATE `_refs/shared/design-review.mjs`, `_refs/shared/review-design-rubric.md`, `test/e2e/design-review-v2.test.mjs`, EDIT `_refs/shared/review-contract.mjs`, EDIT `_refs/shared/visual-craft.mjs`, EDIT `_refs/shared/review-design.md`, EDIT `_refs/shared/review-visual-craft.md`, EDIT `_refs/shared/review-workflow.md`, EDIT `_refs/design/uiux/craft.md` (sau TASK-001, TASK-003) - TDD: `scoreDesignReview` (PC-007, ưu tiên `not-verified` > `rework` > `polish` > `pass`, ghi chú thẩm mỹ không đổi verdict); finding v2 trong `review-contract.mjs` (PC-008, thứ tự kiểm, subject external, viewport 1440/768/390); `CRAFT_SURFACE_PROFILES` + `scoreCraftEvidence` (PC-009, ép `max_accent_hues` = 1 trên ops/dashboard, `not-run` khi thiếu provenance). Rubric `review-design-rubric.md` 9 dimension × profile, tách khách quan/thẩm mỹ, mẫu evidence. `craft.md` chỉ thêm một section ngắn; `review-visual-craft.md` ≤ 1300 từ. Finding v1, `scoreCraft` và hằng cũ không đổi; `npm run test:e2e:uiux` và `npm run test:e2e:review-behavior` vẫn xanh. [AC-016, AC-017, AC-018]

### Phase 3 - Tích hợp, benchmark và đồng bộ catalog
9. TASK-009 · integration · CREATE `_refs/design/visual-library/blocks.mjs`, `_refs/design/visual-library/render-template.mjs`, `test/e2e/design-render-template.test.mjs` (sau TASK-004, TASK-005, TASK-006, TASK-007) - `blocks.mjs` (chỉ module này import `blocks-*`) và `render-template.mjs` (PC-005, PC-011): `renderDesignDocument`, `renderDesignFragment`, wrapper vùng cho base state, `data-modifiers`, binding JSON pointer, `data-mode`, theme switcher theo `data-theme` với script theo hash CSP, `switch_themes ≤ 4`, override token dạng dotted path, luật label/locale, delegate template `legacy_pattern` qua `createPatternPreview({theme_id: 'project', tokens: legacyTokens(theme)})` (ánh xạ font stack về `sans|serif|mono`). Test: mọi template v2 × variant × base state render được, hai lần render cùng byte, không URL mạng; cùng content dưới mọi theme giữ nguyên chữ và vùng; mọi block được tham chiếu tồn tại; quét import (B-001) và literal (B-002) trên module mới. [AC-004, AC-005, AC-007, AC-009, AC-010, AC-024]
10. TASK-010 · integration · EDIT `_refs/design/visual-library/selection.mjs`, `_refs/adlc/visual-companion/screen.mjs`, `_refs/adlc/visual-companion/renderer.mjs`, `_refs/adlc/static-visual-composer.mjs`, `test/e2e/visual-companion-runtime.test.mjs`, `test/e2e/static-visual-composer.test.mjs`, `test/e2e/design-selection-v2.test.mjs` (sau TASK-009, TASK-013) - PC-012: `screen.mjs` thêm kind `design` và option key `pros`/`cons`/`distinctness` (validate qua `validateDesign`); `selection.mjs` sinh entry `design` với `design_sha256` và `editable_preview_sha256` = sha256 của `renderDesignDocument`, entry `pattern` giữ nguyên; companion nhúng `renderDesignFragment(design, {scope})` trong `[data-vc-option]`, không thêm script hash, không switcher; fallback thumbnail theo từng option cho screen `design` (PC-013). TDD `design-selection-v2.test.mjs`; test companion cũ vẫn xanh. [AC-011, AC-012]
11. TASK-011 · integration · CREATE `_refs/design/visual-library/advisor.mjs`, `test/e2e/design-advisor.test.mjs` (sau TASK-009, TASK-010) - TDD `recommendDesignOptions(intent, {limit})` (PC-006): 2–3 option mỗi cặp khác `layout_family` hoặc `themeDistance ≥ 4`, có `pros`/`cons`/`best_when`/`tradeoff`/`distinctness`/`design` đầy đủ, đề xuất theo điểm và hoà theo id, brief thiếu dữ liệu trả `needs-clarification` kèm câu hỏi, cùng input cùng output; `toComparisonScreen` tạo screen v2 preview `design`. Không gọi model (B-004); kết quả chỉ là phản hồi thiết kế. [AC-011]
12. TASK-012 · integration · CREATE `_refs/design/visual-library/handoff-package.mjs`, EDIT `_refs/shared/design-handoff.mjs`, EDIT `_refs/shared/artifact-paths.mjs`, VERIFY-THEN-EDIT `_refs/shared/artifact-lifecycle.mjs`, VERIFY-THEN-EDIT `_refs/cleanup/cleanup-engine.mjs`, VERIFY-THEN-EDIT `_refs/cleanup/offer-policy.mjs`, VERIFY-THEN-EDIT `_refs/shared/product-ledger.mjs`, EDIT `test/e2e/design-handoff-contract.test.mjs`, EDIT `test/e2e/artifact-path-convention.test.mjs`, VERIFY-THEN-EDIT `test/e2e/convention-artifact-lifecycle.test.mjs`, VERIFY-THEN-EDIT `test/e2e/governed-delivery-integration.test.mjs`, VERIFY-THEN-EDIT `test/e2e/product-task-breakdown-contract.test.mjs`, VERIFY-THEN-EDIT `test/e2e/project-context-artifact-lifecycle.test.mjs` (sau TASK-009, TASK-010) - TDD `buildHandoffPackage(design)` (PC-005): `design.json`, `tokens.json` DTCG, `tokens.css`, `preview.html`, `component-map.json`, `states.json`, byte giống hệt với cùng input. Category `package` 3 cấp trong `DESIGN_ASSET_CATEGORIES`, category cũ giữ luật 2 cấp; `design-handoff.mjs` nhận entry selection `design` và `package_refs` tuỳ chọn có sha256. Consumer luật đường dẫn và test tương ứng: chỉ sửa khi hành vi thật sự đổi (verify then edit). Sửa design rồi tạo lại thì HTML và hash đổi và validator handoff vẫn chấp nhận. [AC-012]
13. TASK-013 · integration · EDIT `_refs/design/visual-library/gallery.mjs`, `_refs/design/visual-library/thumbnails.mjs`, `_refs/design/visual-library/capture-thumbnails.mjs`, `test/e2e/design-thumbnails.test.mjs`, `test/e2e/design-visual-library.test.mjs`, `test/e2e/design-visual-browser.mjs` (sau TASK-008, TASK-009) - Gallery: lọc theo profile/domain/job/theme, so sánh theme trên cùng layout và data. `thumbnails.mjs` đọc `index-v2.json` (PC-013, ≤ 512 entry, PNG trong `thumbnails/v2/`, `file` là tên trần). `capture-thumbnails.mjs --catalog-v2` ghi ra thư mục mới; `--catalog` giữ giới hạn 64. Test browser: mọi template ở 1440/768/390 và mọi state khai báo: không tràn ngang, không cắt chữ, không page error, 0 request mạng, lưu screenshot; chấm `scoreCraftEvidence` theo profile; đổi theme giữ chữ và đổi computed style. Test thư viện: catalog, renderer, gallery và thumbnail đồng bộ; 42 variant cũ và 12 example vẫn render. [AC-004, AC-013, AC-014, AC-015, AC-024]
14. TASK-014 · integration · GENERATE `_refs/design/visual-library/thumbnails` (sau TASK-013) - Chụp thumbnail v2 (`--catalog-v2 --out .sdcorejs/tmp/design-system-upgrade/thumbnails-v2`) và chụp lại 42 thumbnail v1 (`--catalog --out .sdcorejs/tmp/design-system-upgrade/thumbnails-v1`) với `SDCOREJS_PLAYWRIGHT_MODULE`/`SDCOREJS_CHROMIUM_PATH`; kiểm đủ file rồi chép vào `thumbnails/v2/` + `index-v2.json` và `thumbnails/` + `index.json`, xoá PNG không còn trong index. Không chụp được thì báo `NOT RUN` và chặn commit phase 3. [AC-013]
15. TASK-015 · Benchmark · CREATE `authoring/evals/design-review-benchmark`, `test/e2e/design-review-benchmark.test.mjs` (sau TASK-008, TASK-009) - Corpus PC-010: ca `clean`, `defect` (lỗi gieo có label `{rubric_dimension, rule_id, target, detectable}`) và `insufficient` cho cả ba profile; runner tất định đo recall theo class, miss, false positive và độ đúng `insufficient`; `baseline-adapter.mjs` chạy detector ở `35917d36` qua `git show` vào thư mục tạm, `baseline-35917d36.json` gắn hash corpus và hash adapter; CI chỉ kiểm hash và tính lại kết quả hiện tại. Harness live là script riêng, không chạy trong CI (B-004). Test: hiện tại không kém baseline, recall ≥ 0.9 trên label `deterministic`, 0 false positive trên ca `clean`, `insufficient` cho verdict `not-verified`. [AC-019]
16. TASK-016 · integration · CREATE `.sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md`, `test/e2e/design-coverage-matrix.test.mjs` (sau TASK-009) - Ma trận coverage bền: mỗi nhu cầu trong yêu cầu gốc (ops, dashboard, landing, theme, review, benchmark) có trạng thái trước (tại `35917d36`) và sau, kèm link template/block/pack id. Test: mọi dòng có đủ trước/sau và mọi id được link tồn tại trong `loadCatalogV2()`. [AC-020]
17. TASK-017 · integration · EDIT `skills/tracks/design/sdcorejs-design.md`, `skills/shared/workflow/review.md`, `_refs/design/uiux/catalog.json`, `_refs/design/uiux/index.md`, `_refs/design/frontend-design.md`, `_refs/design/visual-library/README.md`, `_refs/design/visual-library/thumbnails.md`, `package.json` (sau TASK-008, TASK-011, TASK-012, TASK-014, TASK-015, TASK-016) - Router design nêu luồng brief → advisor → chọn theme → tuỳ biến brand → gói bàn giao, vẫn < 8192 byte (thay câu, không thêm). `review.md` nạp `review-design-rubric.md` cho review design/UI. Đăng ký `dashboards.md` và rubric trong `uiux/catalog.json` + `index.md`; `frontend-design.md` trỏ tới gói bàn giao. README thư viện ghi template/layout variant/block/theme, content pack, state model, advisor, handoff. `package.json`: chỉ thêm các file test mới vào `test:e2e:design-library`, `test:e2e:uiux` và `test:e2e:repository`, cùng script `test:e2e:design-benchmark`; không đổi dependency hay lockfile. [AC-022]

### Phase 4 - Review độc lập, sửa và review lại
18. TASK-018 · integration · CREATE `.sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md` (sau TASK-017) - Hai reviewer độc lập, chỉ đọc: UX và Visual/Accessibility. Mỗi người tự chấm mù trước bằng rubric v2 trên gallery và screenshot 1440/768/390 (không thấy kết quả của nhau). Lead tổng hợp, gộp trùng, phân xử bất đồng, tách lỗi khách quan khỏi thẩm mỹ; sửa qua `sdcorejs-repair-loop` vào đúng file của task sở hữu, chạy lại test tập trung của task đó; review lại tới khi không còn finding chặn. Ghi lại finding, quyết định và lần re-review. [AC-021]

### Phase 5 - Bằng chứng, mirror và cổng cuối
19. TASK-019 · integration · CREATE `.sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-evidence.md` (sau TASK-018) - Hồ sơ bằng chứng: link epic #153 và issue #147–#152 với AC; checklist AC cho mô tả PR; số đo benchmark trước/sau; sha256 screenshot và đường dẫn gallery; danh sách fixture, mock, giới hạn và mục chưa kiểm chứng (live benchmark, lỗi chỉ có trên Windows). Mục nào `NOT RUN` hoặc chưa kiểm chứng thì ghi đúng như vậy, không bao giờ ghi là đạt. [AC-023]
20. TASK-020 · integration · GENERATE `.claude/skills`, `.claude/_refs`, `plugin/skills`, `plugin/_refs`, `codex/skills`, `.cursor/rules/sdcorejs-agent.mdc` (sau TASK-019) - `npm run sync:skills` sinh lại mirror; integration owner cũng chạy lệnh này ở cổng cuối của mỗi phase trước khi commit. Không sửa mirror bằng tay; worker không chạy lệnh này. [AC-022]
21. TASK-021 · integration · VERIFY `package-lock.json` (sau TASK-020) - Cổng cuối: `npm run check:skills`, `npm run check:text-hygiene`, `npm run check:executable-references`, `npm run test:e2e:repository`, `npm run test:e2e:design-browser -- .sdcorejs/tmp/design-system-upgrade/browser-final`, `npm run test:e2e:design-benchmark`; router < 8192 byte; `git diff --exit-code 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88 -- package-lock.json`; `package.json` không đổi `dependencies`/`devDependencies`; không có thư mục skill mới. Sau đó branch-ready chỉ đọc; push và PR chỉ khi người dùng đồng ý. [AC-022, AC-024]

## Acceptance mapping
- AC-001 (automated) → TASK-001 · Missing groups are rejected and upgraded legacy themes render.
- AC-002 (automated) → TASK-004 · Each pair differs in at least four of eight groups, text pairs reach 4.5 to 1 and high-contrast reaches 7 to 1.
- AC-003 (automated) → TASK-004 · Valid v2 themes, listed contrast adjustments, reported unknown tokens and rejected invalid values.
- AC-004 (automated) → TASK-009, TASK-013 · Identical text and regions with different computed styles, and a working gallery comparison.
- AC-005 (automated) → TASK-003, TASK-009 · Every referenced block exists and every kind is declared.
- AC-006 (automated) → TASK-002 · SVG with role img, title, description and data table, proportional geometry and theme palette colors.
- AC-007 (automated) → TASK-005, TASK-009 · Approval, workflow timeline, task, work queue, calendar, notifications, audit, roles and kanban render with operational states.
- AC-008 (automated) → TASK-005 · At least four screens per pack, no placeholders and consistent record identities.
- AC-009 (automated) → TASK-006, TASK-009 · KPI with period and comparison, trend, comparison, distribution, attention with next action, filters, drill-down and funnel where relevant, with labelled units and baselines.
- AC-010 (automated) → TASK-007, TASK-009 · One primary call to action in the first viewport, a repeated call to action and pricing, testimonials, FAQ and contact available.
- AC-011 (automated) → TASK-010, TASK-011 · Two or three distinct options with trade-offs, previews and a reasoned default, stable output, or clarifying questions for insufficient briefs.
- AC-012 (automated) → TASK-010, TASK-012 · Valid DTCG tokens, CSS variables, component map and states, changed HTML and hash after edits and acceptance by the design handoff validator.
- AC-013 (automated) → TASK-013, TASK-014 · Each has a renderer, gallery entry and current-revision thumbnail, and gallery filters work.
- AC-014 (automated) → TASK-013 · No horizontal overflow, clipped text, page errors or network requests, with saved screenshots.
- AC-015 (automated) → TASK-013 · Every measured dimension scores two, and landing pages with expressive themes pass the landing profile.
- AC-016 (automated) → TASK-008 · Ops and dashboard tropes are rejected, landing expressiveness requires theme declaration and contrast rules are unchanged.
- AC-017 (automated) → TASK-008 · Anchored scores per dimension, separated objective and aesthetic results, not-verified when a required dimension is NOT RUN and no craft score without capture provenance.
- AC-018 (automated) → TASK-008 · Incomplete v2 findings are rejected, external subjects pass and v1 fixtures stay valid.
- AC-019 (automated) → TASK-015 · Per-class recall, misses, false positives and insufficient-evidence accuracy, current not worse than baseline, recall at least 0.9 on detectable labels and zero false positives on clean cases.
- AC-020 (automated) → TASK-016 · Every requested need has a before and after status and a template link.
- AC-021 (manual) → TASK-018 · Triaged findings, applied repairs and a re-review with no open blocking finding.
- AC-022 (automated) → TASK-017, TASK-020, TASK-021 · All pass, the design router stays within 8 KiB and no dependency or skill directory is added.
- AC-023 (manual) → TASK-019 · Linked epic and issues with criteria, a pull request checklist and an evidence document listing fixtures, mocks, limitations and unverified items.
- AC-024 (automated) → TASK-003, TASK-009, TASK-013, TASK-021 · All 42 legacy variants and 12 examples render and their tests pass.

## Verification
- `node --test test/e2e/design-tokens.test.mjs` - Theme v2 schema, legacy upgrade, CSS variables, DTCG export, contrast, themeDistance, themeCraftScale (AC-001).
- `node --test test/e2e/design-charts.test.mjs` - Chart primitives deterministic, proportional and accessible (AC-006).
- `node --test test/e2e/design-foundation.test.mjs` - Shared helpers, vocabulary, fragment/template/block/pack/design validators, catalog merge (AC-005, AC-024).
- `node --test test/e2e/design-themes.test.mjs` - Nine directional themes, distinctness, contrast, brand derivation and import (AC-002, AC-003).
- `node --test test/e2e/design-ops-templates.test.mjs` - Ops blocks, templates, states and domain packs (AC-007, AC-008).
- `node --test test/e2e/design-dashboard-templates.test.mjs` - Dashboard layouts and nine dashboard packs (AC-009).
- `node --test test/e2e/design-landing-templates.test.mjs` - Landing sections, nine pages and conversion path (AC-010).
- `node --test test/e2e/design-review-v2.test.mjs` - Rubric v2 verdicts, finding v2, surface craft profiles (AC-016, AC-017, AC-018).
- `npm run test:e2e:uiux` - uiux knowledge and visual-craft regressions stay green after TASK-008.
- `npm run test:e2e:review-behavior` - Review behaviour fixtures stay green after review-contract v2.
- `node --test test/e2e/design-render-template.test.mjs` - Every template x variant x state renders deterministically offline, theme switch keeps content, import and literal scans (AC-004 static, AC-005, AC-007, AC-009, AC-010, AC-024).
- `node --test test/e2e/design-selection-v2.test.mjs` - Design selection entries and hashes (AC-012).
- `npm run test:e2e:visual-companion` - Visual companion design kind, scoped fragments and per-option fallback.
- `node --test test/e2e/design-advisor.test.mjs` - Advisor options, distinctness, determinism and clarification (AC-011).
- `node --test test/e2e/design-handoff-contract.test.mjs` - Handoff package and validator acceptance (AC-012).
- `node --test test/e2e/artifact-path-convention.test.mjs` - Three-level package category and unchanged two-level categories.
- `npm run test:e2e:design-library` - Catalog, renderer, gallery and thumbnail sync, legacy variants and examples (AC-013, AC-024).
- `npm run test:e2e:design-browser -- .sdcorejs/tmp/design-system-upgrade/browser` - 1440/768/390 x states: no overflow, clipping, page error or network request; screenshots; craft profile; theme switch computed style (AC-004, AC-014, AC-015). Requires SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH.
- `node _refs/design/visual-library/capture-thumbnails.mjs --catalog-v2 --out .sdcorejs/tmp/design-system-upgrade/thumbnails-v2` - Capture v2 thumbnails for every template variant (AC-013).
- `node _refs/design/visual-library/capture-thumbnails.mjs --catalog --out .sdcorejs/tmp/design-system-upgrade/thumbnails-v1` - Recapture the 42 v1 thumbnails at the new library revision.
- `node --test test/e2e/design-review-benchmark.test.mjs` - Benchmark recall, misses, false positives and insufficient-evidence accuracy versus baseline (AC-019).
- `node --test test/e2e/design-coverage-matrix.test.mjs` - Coverage matrix before/after and resolvable links (AC-020).
- `npm run sync:skills` - Regenerate mirrors at every phase gate (AC-022).
- `npm run check:skills` - Mirrors match source (AC-022).
- `npm run check:text-hygiene` - English-only source and mojibake guard (INV-004).
- `npm run check:executable-references` - Referenced scripts and paths resolve.
- `npm run test:e2e:repository` - Repository suite including every new design test and router size budget (AC-022).
- `git diff --exit-code 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88 -- package-lock.json` - No dependency or lockfile change (AC-022).
- Thủ công: TASK-018 ghi review độc lập và review lại (AC-021); TASK-019 ghi bằng chứng bàn giao, issue và checklist PR (AC-023).
- Bỏ qua: `npm test` đầy đủ (golden Angular/NestJS/Next.js không bị đụng, CI vẫn chạy), benchmark live (tuỳ chọn, cần cho phép riêng).

## Self-review
- Coverage hợp lệ ở stage `plan`, revision 2:
  - điền `task_refs` và `evidence_refs`;
  - D-001 thêm `validation_boundary` kind `none`.
  - Không đổi hay đánh số lại ID nào.
- Goal-backward: 5 goal, 21 task, approval-ready sau 2 vòng.
  - Vòng 1 có 4 blocker: justification của TASK-001, TASK-003 và TASK-007 không ánh xạ ngược; evidence của dashboard, landing, thumbnail và bằng chứng không thuộc invariant nào.
  - Vòng 2 sửa hết: thêm ref vào evidence; TASK-006/007 thực thi INV-005 (chỉ CSS variable); TASK-014 thực thi INV-003; TASK-019 thực thi INV-006 (mục chưa kiểm chứng không bao giờ ghi là đạt).
- Validation map: 25 hàng, hợp lệ khi kiểm với một bản duyệt coverage tạm trong bộ nhớ. Artifact duyệt coverage thật chỉ được tạo khi plan được duyệt.
- Kiểm trên chính file này: `validateArchitectureDraftPlanHandoff`, `validateRepositoryPlan`, `compileParallelContext` và round-trip của khối `plan_context`.
- Rủi ro:
  - Router design sát ngưỡng 8192 byte (8115). TASK-017 thay câu chứ không thêm.
  - `review-visual-craft.md` có budget 1300 từ; phần giải thích profile đặt trong rubric mới.
  - Phase 2 chưa render được trang hoàn chỉnh vì composition ở phase 3. Tác giả kiểm block, fragment và pack bằng unit test; render toàn trang, browser và craft được kiểm ở phase 3, còn chất lượng hình ảnh ở phase 4.

## plan_context

```yaml
plan_context:
  schema_version: 2
  source: sdcorejs-plan
  contract_id: design-system-upgrade-20261219
  requirement_id: design-system-upgrade
  track: workflow
  stack_profile: markdown-skill-pack
  target_root: .
  target_root_kind: sdcorejs-agent-authoring-repo
  owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  owner_repository_role: standalone
  owner_module_id: null
  execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
  integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  source_revision: 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88
  spec_draft_path: .sdcorejs/docs/workflow/2026-12-19-00-37-design-system-upgrade-spec.md
  architecture_draft_path: .sdcorejs/docs/architecture/2026-12-19-01-10-design-system-upgrade-architecture.md
  plan_draft_path: .sdcorejs/docs/workflow/2026-12-19-01-28-design-system-upgrade-plan.md
  approved_spec_path: .sdcorejs/specs/workflow/2026-12-19-00-37-design-system-upgrade.md
  approved_spec_hash: sha256:v1:e0b8853d917a43b79c2ff7035f4d3eed229af599553d49331a28ce104818387e
  approved_spec_reference:
    repository_id: github.com/sdcorejs/sdcorejs-agent
    artifact_id: spec-design-system-upgrade-20261219-r1
    artifact_kind: spec
    revision: 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88
    approval_hash: sha256:v1:e0b8853d917a43b79c2ff7035f4d3eed229af599553d49331a28ce104818387e
    repository_relative_path: .sdcorejs/specs/workflow/2026-12-19-00-37-design-system-upgrade.md
  approved_architecture_path: .sdcorejs/architecture/workflow/2026-12-19-01-10-design-system-upgrade.md
  approved_architecture_hash: sha256:v1:b3228491995daf9f7e28888173ce457210e872f0dc44b02b915a087c3851a3a7
  approved_architecture_reference:
    repository_id: github.com/sdcorejs/sdcorejs-agent
    artifact_id: architecture-design-system-upgrade-20261219-r1
    artifact_kind: architecture
    revision: 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88
    approval_hash: sha256:v1:b3228491995daf9f7e28888173ce457210e872f0dc44b02b915a087c3851a3a7
    repository_relative_path: .sdcorejs/architecture/workflow/2026-12-19-01-10-design-system-upgrade.md
  architecture_gate:
    valid: true
    required: true
    status: required
    signals:
      - conflicting-independent-unit-decisions
      - integration-owner-dependency-direction
      - public-api-contract
    bypass: null
    rationale: Public schemas for theme v2, block and template composition, design.json and DTCG export and finding contract v2 change; four independent authors must share tokens, blocks and charts; the foundation must freeze before fan-out.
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
    approved_architecture_path: .sdcorejs/architecture/workflow/2026-12-19-01-10-design-system-upgrade.md
    approved_architecture_hash: sha256:v1:b3228491995daf9f7e28888173ce457210e872f0dc44b02b915a087c3851a3a7
    owner_repository_id: github.com/sdcorejs/sdcorejs-agent
    owner_module_id: null
    execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
    integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
    trigger:
      required: true
      signals:
        - conflicting-independent-unit-decisions
        - integration-owner-dependency-direction
        - public-api-contract
      rationale: Public schemas for theme v2, block and template composition, design.json and DTCG export and finding contract v2 change; four independent authors must share tokens, blocks and charts; the foundation must freeze before fan-out.
    invariants:
      - id: INV-001
        statement: Previews are self-contained and deterministic, make no network request and keep the CSP-hashed script; theme, mode and state switch by attributes.
        scope: visual-library renderers, charts, handoff package and selection
        owner: integration owner
        rationale: Offline deterministic previews are the basis for thumbnails, hashes and handoff identity.
        verification_method: Browser test records zero requests; rendering the same design twice yields identical bytes.
        requirement_refs:
          - R-004
          - R-011
          - R-013
        decision_refs:
          - D-002
          - D-007
      - id: INV-002
        statement: A preview, selection, advisor recommendation or score is design feedback and never approval.
        scope: advisor, screen v2 design previews, selection, handoff and review scoring
        owner: integration owner
        rationale: Approval gates stay with the user.
        verification_method: visual-offer, design-handoff, selection and advisor tests assert design-feedback-only authority.
        requirement_refs:
          - R-010
          - R-011
          - R-015
        decision_refs:
          - D-011
      - id: INV-003
        statement: Existing preview inputs, selections, handoffs and v1 review findings still validate and render; recorded previews may become stale under the unchanged revision rule.
        scope: library.mjs, render-pattern.mjs, screen.mjs, renderer.mjs, static-visual-composer.mjs, selection.mjs, design-handoff.mjs, artifact-paths.mjs, thumbnails.mjs and review-contract.mjs
        owner: integration owner
        rationale: Consumers and recorded inputs depend on the current contracts.
        verification_method: Existing design-visual-library, design-handoff-contract, design-thumbnails, visual-companion, artifact-path, cleanup, review-contract, visual-craft and uiux suites pass unchanged.
        requirement_refs:
          - R-016
          - R-020
        decision_refs:
          - D-001
      - id: INV-004
        statement: Skill and reference source stays English only and locale neutral.
        scope: skills/** and _refs/**
        owner: integration owner
        rationale: Pack source language rule.
        verification_method: Text hygiene and skill checks in the repository suite.
        requirement_refs:
          - R-020
        decision_refs:
          - D-008
      - id: INV-005
        statement: Every theme in every mode on every profile meets the contrast floor.
        scope: themes, tokens.mjs and brand-tokens.mjs
        owner: theme author
        rationale: Expressiveness never relaxes accessibility.
        verification_method: checkThemeContrast runs on every theme, mode and derived theme in unit tests.
        requirement_refs:
          - R-002
          - R-014
        decision_refs:
          - D-003
      - id: INV-006
        statement: Review stays read-only and an unverified required dimension never yields a passing verdict.
        scope: design-review.mjs, visual-craft.mjs and review-contract.mjs
        owner: review author
        rationale: Unverified content must never be graded as passing.
        verification_method: scoreDesignReview and scoreCraftEvidence tests with NOT RUN dimensions and missing provenance.
        requirement_refs:
          - R-015
          - R-016
        decision_refs:
          - D-005
      - id: INV-007
        statement: The sdcorejs-design router stays strictly below 8192 bytes.
        scope: skills/tracks/design/sdcorejs-design.md
        owner: integration owner
        rationale: The router budget is a tested repository constraint with 77 bytes of headroom.
        verification_method: Existing design-handoff-contract budget test.
        requirement_refs:
          - R-020
        decision_refs:
          - D-008
    boundaries:
      - id: B-001
        statement: Profile block modules are additive; they never import each other or patch legacy renderers, and only blocks.mjs imports them.
        invariant_refs:
          - INV-003
      - id: B-002
        statement: New modules use CSS variables and carry no color, font-size or shadow literals except the frozen container breakpoints; legacy literals stay.
        invariant_refs:
          - INV-005
      - id: B-003
        statement: Previews stay single self-contained HTML documents with the current CSP; theme, mode and state switch by attributes on the frame.
        invariant_refs:
          - INV-001
      - id: B-004
        statement: Advisor code, the deterministic benchmark runner and CI never call a model; the optional live harness is a separate explicitly authorized script reported separately.
        invariant_refs:
          - INV-002
          - INV-006
      - id: B-005
        statement: Selections, previews, recommendations and scores carry design-feedback-only authority.
        invariant_refs:
          - INV-002
      - id: B-006
        statement: The foundation depends only on frozen export shapes of author files, provided as stubs; rolling back an author wave restores the stubs.
        invariant_refs:
          - INV-003
    dependency_directions:
      - from: blocks-ops.mjs, blocks-dashboard.mjs and blocks-web.mjs
        to: render-shared.mjs and charts.mjs
        rationale: Authors reuse shared primitives and charts only.
        invariant_refs:
          - INV-003
          - INV-005
      - from: blocks.mjs
        to: blocks-ops.mjs, blocks-dashboard.mjs and blocks-web.mjs
        rationale: The foundation registry is the single wiring point.
        invariant_refs:
          - INV-003
      - from: render-template.mjs
        to: library.mjs, blocks.mjs, tokens.mjs and styles-<profile>.mjs
        rationale: One renderer composes catalog, blocks, tokens and styles.
        invariant_refs:
          - INV-001
      - from: advisor.mjs, handoff-package.mjs, selection.mjs, gallery.mjs and thumbnails.mjs
        to: render-template.mjs, library.mjs, tokens.mjs and brand-tokens.mjs
        rationale: Advice, handoff, selection, gallery and thumbnails share one renderer and token authority.
        invariant_refs:
          - INV-001
          - INV-002
          - INV-003
      - from: visual companion renderer.mjs and static-visual-composer.mjs
        to: render-template.mjs and thumbnails.mjs
        rationale: Comparison screens embed design options as scoped fragments; only screen.mjs stays free of block renderers.
        invariant_refs:
          - INV-001
          - INV-002
      - from: design-review-benchmark runner
        to: render-template.mjs, visual-craft.mjs, design-review.mjs and review-contract.mjs
        rationale: The benchmark measures the shipped detectors and contracts.
        invariant_refs:
          - INV-006
    data_state_owners:
      - subject: token core, charts, shared primitives, block registry, template renderer, catalog loader, selection, screen kinds, handoff package, thumbnails and package persistence
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_path: _refs/design/visual-library/ foundation files, _refs/adlc/visual-companion/{screen,renderer}.mjs, _refs/adlc/static-visual-composer.mjs, _refs/shared/design-handoff.mjs, _refs/shared/artifact-paths.mjs and its path-rule consumers
        invariant_refs:
          - INV-001
          - INV-002
          - INV-003
      - subject: directional themes, theme catalog fragment and brand derivation
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_path: _refs/design/visual-library/themes/v2/, catalog/themes.json and brand-tokens.mjs
        invariant_refs:
          - INV-005
      - subject: ops, dashboard and web blocks, styles, catalog fragments, content packs and surface guidance
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_path: _refs/design/visual-library/{blocks,styles}-<profile>.mjs, catalog/<profile>.json, content-packs/ and _refs/design/uiux/{charts,dashboards,public-web}.md
        invariant_refs:
          - INV-003
          - INV-005
      - subject: design review rubric, finding contract v2, craft profiles and review guidance
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_path: _refs/shared/{design-review.mjs,review-design-rubric.md,review-contract.mjs,visual-craft.mjs,review-design.md,review-visual-craft.md,review-workflow.md}
        invariant_refs:
          - INV-006
      - subject: benchmark corpus, labels, baseline adapter, baseline and runner
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_path: authoring/evals/design-review-benchmark/
        invariant_refs:
          - INV-006
    public_contracts:
      - id: PC-001
        kind: api
        statement: Theme schema v2 with frozen ids and per-profile defaults; tokens.mjs exports THEME_TOKEN_GROUPS, validateTheme, upgradeTheme, resolveTheme, themeCssVariables, exportTokens, contrastRatio, checkThemeContrast, themeDistance and themeCraftScale; brand-tokens.mjs exports deriveTheme and importTokens; the frozen CSS variable list with data-mode and data-theme switching.
        owner: integration owner (tokens.mjs) and theme author (themes, brand-tokens.mjs)
        compatibility: Legacy themes, loadTheme, catalog.themes and the thirteen accepted token keys are unchanged; legacy variable names are kept; v1 themes upgrade with background-aware defaults through loadThemeV2.
        migration: None.
        invariant_refs:
          - INV-003
          - INV-005
      - id: PC-002
        kind: data-model
        statement: Catalog fragments per profile plus a themes fragment, template and block schemas, id prefixes, frozen domain, job and layout_family vocabularies with a legacy mapping, and the profile to surface mapping.
        owner: integration owner
        compatibility: catalog.json and legacy loaders are unchanged; duplicate ids across sources fail; block ids validate from fragments.
        migration: None; fragments are additive.
        invariant_refs:
          - INV-003
      - id: PC-003
        kind: api
        statement: charts.mjs renderChart with a required id for kpi, line, area, bar, grouped-bar, stacked-bar, histogram, donut and funnel, producing accessible SVG, caption and data table with chart palette variables.
        owner: integration owner
        compatibility: New module imported directly by blocks.
        migration: None.
        invariant_refs:
          - INV-001
      - id: PC-004
        kind: data-model
        statement: Content packs under content-packs/domains, dashboards and web bind screens to templates and variants with fictional English content, region-keyed for new templates and pattern-keyed for legacy templates.
        owner: ops, dashboard and landing authors
        compatibility: sample-content.json stays for legacy patterns; legacy-bound content validates through validatePatternPreview.
        migration: None.
        invariant_refs:
          - INV-004
      - id: PC-005
        kind: data-model
        statement: design.json schema version 1, renderDesignDocument, renderDesignFragment, legacy delegation through renderPatternDocument, buildHandoffPackage, the preview written to the existing wireframe category and five data files under a three-level package category .sdcorejs/design/packages/<feature>/<screen>/<fixed file>.
        owner: integration owner
        compatibility: Handoff binds the wireframe copy of the preview through the unchanged html editable_source rule; optional package_refs validate the data files; component-map rows use the existing component_mapping shape; existing categories keep the two-level rule and path-rule consumers are updated with their tests.
        migration: None.
        invariant_refs:
          - INV-001
          - INV-002
          - INV-003
      - id: PC-006
        kind: api
        statement: advisor.mjs recommendDesignOptions with vocabulary-bound intents, options carrying pros, cons, best_when, tradeoff, distinctness and a full design, a reasoned recommendation or clarifying questions, and toComparisonScreen.
        owner: integration owner
        compatibility: New module producing screen v2 with the additive design preview kind.
        migration: None.
        invariant_refs:
          - INV-002
      - id: PC-007
        kind: api
        statement: design-review.mjs DESIGN_REVIEW_DIMENSIONS, DESIGN_REVIEW_PROFILES and scoreDesignReview with not-verified, rework, polish and pass verdicts in that precedence.
        owner: review author
        compatibility: New module.
        migration: None.
        invariant_refs:
          - INV-006
      - id: PC-008
        kind: api
        statement: Finding contract v2 is a complete v1 uiux finding (uiux classification, evidence_kind, rule_id, verification, limitation, consistency fields for convention) plus finding_version 2, id, rubric_dimension, target grammar, evidence with named viewport and state, verification status and a repository or external subject.
        owner: review author
        compatibility: v2 fields validate first, then the durable check with an external-subject exception for repository_id, then the unchanged uiux and consistency paths; findings without finding_version keep the v1 path; external subjects are not repairable.
        migration: None.
        invariant_refs:
          - INV-003
          - INV-006
      - id: PC-009
        kind: api
        statement: visual-craft.mjs CRAFT_SURFACE_PROFILES with the frozen expressiveness flag mapping for web and scoreCraftEvidence taking a theme scale and returning not-run without capture provenance.
        owner: review author
        compatibility: scoreCraft, combineCraftScore, existing constants and the UX-CRAFT rule lines keep their signatures, values and text.
        migration: None.
        invariant_refs:
          - INV-003
          - INV-005
          - INV-006
      - id: PC-010
        kind: data-model
        statement: Benchmark case.json with class, profile, input, viewports, states and labels keyed by rubric_dimension, rule_id and target, the match rule, expected outcomes per class and a baseline bound to corpus and baseline-adapter hashes.
        owner: benchmark author
        compatibility: The earlier design-review eval stays.
        migration: None.
        invariant_refs:
          - INV-006
      - id: PC-011
        kind: api
        statement: Frozen base and modifier state ids, the template and block state rule, attribute-toggled modifier markup, the pure block renderer signature with ctx, JSON-pointer bind into region-keyed content, fragment-declared optional template labels, the frozen render-shared helper list including the drill-down dataTable with foundation SHARED_LABELS, the locale completeness rule and the legacy container breakpoints.
        owner: integration owner
        compatibility: Legacy states, PREVIEW_LABELS and breakpoints are unchanged.
        migration: None.
        invariant_refs:
          - INV-001
          - INV-003
      - id: PC-012
        kind: api
        statement: Screen v2 gains the design preview kind and pros, cons and distinctness option keys; design previews always yield design selection entries hashed from renderDesignDocument; design-handoff accepts design and pattern entries; the visual companion embeds design options as scoped fragments without a new script hash.
        owner: integration owner
        compatibility: Existing preview kinds, option keys and pattern selection entries are unchanged.
        migration: None.
        invariant_refs:
          - INV-002
          - INV-003
      - id: PC-013
        kind: data-model
        statement: A separate thumbnails/index-v2.json with PNGs under thumbnails/v2 keyed by template, variant and theme with v1 integrity fields and up to 512 entries, a catalog-v2 capture mode and per-option fallback only for screens with design previews.
        owner: integration owner
        compatibility: index.json v1, its reader, its 64-entry cap, the capture contract and whole-screen fallback for pattern-only screens stay.
        migration: None; thumbnails are recaptured per integration.
        invariant_refs:
          - INV-001
          - INV-003
    security_trust_boundaries: []
    cross_repository_integration: []
    adopted_decision_refs:
      - D-001
      - D-002
      - D-003
      - D-005
      - D-007
      - D-008
      - D-009
      - D-010
      - D-011
    deferred_decision_refs: []
    assumption_refs:
      - A-001
      - A-002
      - A-004
    validation_obligations:
      - id: VAL-001
        expected_proof: Theme schema, upgrade of every legacy theme, contrast in every mode, themeDistance predicate and themeCraftScale unit tests.
        owner: theme and token tests
        acceptance_criterion_refs:
          - AC-001
          - AC-002
        invariant_refs:
          - INV-005
      - id: VAL-002
        expected_proof: deriveTheme and importTokens tests with valid, low-contrast and invalid inputs.
        owner: theme tests
        acceptance_criterion_refs:
          - AC-003
        invariant_refs:
          - INV-005
      - id: VAL-003
        expected_proof: Catalog fragment merge, duplicate id rejection, vocabulary and template-to-block reference tests, plus legacy pattern rendering.
        owner: design library tests
        acceptance_criterion_refs:
          - AC-005
          - AC-024
        invariant_refs:
          - INV-003
      - id: VAL-004
        expected_proof: Chart geometry, determinism, unique ids and accessibility tests for every chart type.
        owner: chart tests
        acceptance_criterion_refs:
          - AC-006
        invariant_refs:
          - INV-001
      - id: VAL-005
        expected_proof: Browser render of every template and state at 1440, 768 and 390 px with zero requests, no overflow, attribute theme switching and craft profile scores, reported NOT RUN without a browser.
        owner: design browser test
        acceptance_criterion_refs:
          - AC-004
          - AC-014
          - AC-015
        invariant_refs:
          - INV-001
          - INV-005
      - id: VAL-006
        expected_proof: Advisor tests over at least twelve briefs for distinctness, determinism, reasoned recommendation, clarification and comparison screen validity.
        owner: advisor tests
        acceptance_criterion_refs:
          - AC-011
        invariant_refs:
          - INV-002
      - id: VAL-007
        expected_proof: Handoff package tests for DTCG validity, byte-identical regeneration, hash change after edits, wireframe binding, three-level package paths, design selection entries including legacy templates and acceptance by design-handoff.mjs.
        owner: handoff package tests
        acceptance_criterion_refs:
          - AC-012
        invariant_refs:
          - INV-001
          - INV-002
          - INV-003
      - id: VAL-008
        expected_proof: scoreDesignReview, scoreCraftEvidence and finding v2 tests including NOT RUN, missing provenance, external subjects, unchanged uiux checks and legacy v1 fixtures.
        owner: review tests
        acceptance_criterion_refs:
          - AC-016
          - AC-017
          - AC-018
        invariant_refs:
          - INV-003
          - INV-006
      - id: VAL-009
        expected_proof: Benchmark test that checks corpus and adapter hashes, recomputes current results with the match rule and enforces recall and false-positive thresholds in CI.
        owner: benchmark test
        acceptance_criterion_refs:
          - AC-019
        invariant_refs:
          - INV-006
      - id: VAL-010
        expected_proof: Import and literal scans of new modules, the router budget test, text hygiene and skill checks.
        owner: integration owner
        acceptance_criterion_refs:
          - AC-022
        invariant_refs:
          - INV-003
          - INV-004
          - INV-005
          - INV-007
      - id: VAL-011
        expected_proof: Ops template tests render every new ops template with its base states and declared modifiers.
        owner: ops tests
        acceptance_criterion_refs:
          - AC-007
        invariant_refs:
          - INV-001
      - id: VAL-012
        expected_proof: Content pack tests check five domain packs with at least four bound screens, no placeholders and consistent record ids.
        owner: ops tests
        acceptance_criterion_refs:
          - AC-008
        invariant_refs:
          - INV-004
      - id: VAL-013
        expected_proof: Dashboard tests check nine dashboard packs for KPI, trend, comparison, distribution, attention with next action, filters, drill-down and funnel where required.
        owner: dashboard tests
        acceptance_criterion_refs:
          - AC-009
        invariant_refs:
          - INV-001
      - id: VAL-014
        expected_proof: Landing tests check fourteen sections and nine pages composed only from sections with one primary and one repeated call to action.
        owner: landing tests
        acceptance_criterion_refs:
          - AC-010
        invariant_refs:
          - INV-001
      - id: VAL-015
        expected_proof: A consistency test walks every template and variant for renderer, gallery entry, filters and a current index-v2.json entry, while index.json v1 and its tests stay valid.
        owner: integration owner
        acceptance_criterion_refs:
          - AC-013
        invariant_refs:
          - INV-001
          - INV-003
      - id: VAL-016
        expected_proof: A document test checks the coverage matrix has a before and after row with a template link for every requested need.
        owner: integration owner
        acceptance_criterion_refs:
          - AC-020
        invariant_refs:
          - INV-004
    profile_sections:
      frontend_architecture_ref: null
      agent_architecture_ref: null
    change_control:
      revision: 1
      supersedes: null
  approved_plan_path: ""
  approved_plan_hash: ""
  supersedes: null
  decision_coverage:
    schema_version: 1
    revision: 2
    records:
      - id: R-001
        type: requirement
        statement: Theme tokens v2 cover typography, spacing and density, radius, elevation, border, light and dark color roles with status and focus, and chart palettes; v1 themes upgrade with defaults.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-001
          - TASK-004
      - id: R-002
        type: requirement
        statement: The theme catalog ships enterprise, minimal, modern-saas, premium, editorial, creative, dark, high-contrast and data-dense directions that differ measurably and meet contrast; the six legacy themes remain.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-001
          - TASK-004
      - id: R-003
        type: requirement
        statement: Brand customization derives a theme from brand inputs, imports DTCG JSON or CSS variables, adjusts for contrast with a report and rejects invalid values.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-004
      - id: R-004
        type: requirement
        statement: The same layout and content re-render under any theme, with an offline theme switcher in previews and a theme comparison in the gallery.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-009
          - TASK-013
      - id: R-005
        type: requirement
        statement: A composable block system distinguishes template, layout variant, block and theme, and templates reference only catalogued blocks.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-003
          - TASK-009
      - id: R-006
        type: requirement
        statement: Deterministic dependency-free inline SVG chart primitives cover KPI sparkline, trend, comparison, distribution, funnel and drill-down table with text alternatives and theme chart palettes.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-002
          - TASK-006
      - id: R-007
        type: requirement
        statement: Ops portal templates add approval, workflow timeline, task management, calendar, notifications, audit history and roles and permissions, upgrade work queue and kanban, add operational states and ship CRM, ERP, HRM, Sales and Inventory content packs.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-005
          - TASK-009
      - id: R-008
        type: requirement
        statement: Executive, analytics, operations, sales, finance, inventory, customer, project and performance dashboards show KPI, trend, comparison, distribution, attention with next action, funnel where relevant, drill-down and filters.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-006
          - TASK-009
      - id: R-009
        type: requirement
        statement: A landing section library and nine full pages for SaaS, product, corporate, agency, service, e-commerce, portfolio, campaign and lead generation are composed from sections while legacy web patterns keep working.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-007
          - TASK-009
      - id: R-010
        type: requirement
        statement: An advisor turns a structured intent from a natural-language brief into two or three distinct options with trade-offs, previews and a reasoned default, or asks clarifying questions when the intent is insufficient.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-010
          - TASK-011
      - id: R-011
        type: requirement
        statement: A selected option produces an editable handoff package of design.json, DTCG tokens, CSS variables, regenerable preview HTML, component map and state list accepted by the design handoff contract.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-010
          - TASK-012
      - id: R-012
        type: requirement
        statement: Catalog, selector, renderer, gallery, thumbnails and editable previews stay synchronized from one catalog source with gallery filters.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-003
          - TASK-010
          - TASK-013
          - TASK-014
          - TASK-017
      - id: R-013
        type: requirement
        statement: Every template renders verifiably at 1440, 768 and 390 pixels in all relevant states.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-013
      - id: R-014
        type: requirement
        statement: Craft rules apply per surface, strict on ops and dashboards, theme-declared expressiveness on landing, with contrast and accessibility everywhere.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-007
          - TASK-008
          - TASK-013
      - id: R-015
        type: requirement
        statement: A reusable review rubric v2 scores nine dimensions per surface profile for internal and supplied designs, separates objective defects from taste and never passes unverified dimensions.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-008
      - id: R-016
        type: requirement
        statement: An additive finding contract v2 requires evidence reference, viewport, state, severity, impact, fix, re-verification, classification and verification status, accepts external subjects and keeps v1 outputs valid.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-008
      - id: R-017
        type: requirement
        statement: A design review benchmark of clean, seeded-defect and insufficient-evidence designs measures detection, misses, false positives and insufficient-evidence accuracy for baseline and current in CI, with an optional live harness.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-015
      - id: R-018
        type: requirement
        statement: A durable coverage matrix records each need before and after the upgrade.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-016
      - id: R-019
        type: requirement
        statement: Independent UX and visual accessibility reviewers assess blind first, and the integration owner consolidates, repairs and re-reviews.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-018
      - id: R-020
        type: requirement
        statement: English-only source, no new skills, a design router within 8 KiB, synchronized mirrors, no new runtime dependency, backward compatibility and full validation hold.
        source: authoritative-contract
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-003
          - TASK-009
          - TASK-017
          - TASK-020
          - TASK-021
      - id: R-021
        type: requirement
        statement: Delivery includes a GitHub epic and workstream issues, per-phase commits on one branch, one final pull request after user consent and a durable evidence document with limitations.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs:
          - TASK-019
      - id: AC-001
        type: acceptance-criterion
        statement: The theme v2 schema requires every token group and v1 themes still render.
        behavior: Schema validation runs on every theme and on upgraded v1 themes.
        expected_result: Missing groups are rejected and upgraded legacy themes render.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-001
        task_refs:
          - TASK-001
      - id: AC-002
        type: acceptance-criterion
        statement: Nine directional themes differ measurably and meet contrast.
        behavior: themeDistance and contrast checks run over every theme pair and role pair.
        expected_result: Each pair differs in at least four of eight groups, text pairs reach 4.5 to 1 and high-contrast reaches 7 to 1.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-002
        task_refs:
          - TASK-004
      - id: AC-003
        type: acceptance-criterion
        statement: Brand derivation and token import produce valid themes with reported adjustments.
        behavior: deriveTheme and importTokens run on valid, low-contrast and invalid inputs.
        expected_result: Valid v2 themes, listed contrast adjustments, reported unknown tokens and rejected invalid values.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-003
        task_refs:
          - TASK-004
      - id: AC-004
        type: acceptance-criterion
        statement: Theme switching keeps layout and content.
        behavior: One design.json renders under two themes and the preview switcher toggles themes offline.
        expected_result: Identical text and regions with different computed styles, and a working gallery comparison.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-004
        task_refs:
          - TASK-009
          - TASK-013
      - id: AC-005
        type: acceptance-criterion
        statement: The catalog separates template, layout variant, block and theme.
        behavior: A schema test walks every template composition.
        expected_result: Every referenced block exists and every kind is declared.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-005
        task_refs:
          - TASK-003
          - TASK-009
      - id: AC-006
        type: acceptance-criterion
        statement: Chart primitives are deterministic, proportional and accessible.
        behavior: Each chart type renders fixture data.
        expected_result: SVG with role img, title, description and data table, proportional geometry and theme palette colors.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-006
        task_refs:
          - TASK-002
      - id: AC-007
        type: acceptance-criterion
        statement: Ops templates cover the requested workflows and states.
        behavior: Each new ops template renders data and its declared states.
        expected_result: Approval, workflow timeline, task, work queue, calendar, notifications, audit, roles and kanban render with operational states.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-007
        task_refs:
          - TASK-005
          - TASK-009
      - id: AC-008
        type: acceptance-criterion
        statement: Five domain content packs are consistent and complete.
        behavior: A content test reads each pack and its template bindings.
        expected_result: At least four screens per pack, no placeholders and consistent record identities.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-007
        task_refs:
          - TASK-005
      - id: AC-009
        type: acceptance-criterion
        statement: Nine dashboard types support reading, detection and next action.
        behavior: Each dashboard type renders its regions and charts.
        expected_result: KPI with period and comparison, trend, comparison, distribution, attention with next action, filters, drill-down and funnel where relevant, with labelled units and baselines.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-006
          - R-008
        task_refs:
          - TASK-006
          - TASK-009
      - id: AC-010
        type: acceptance-criterion
        statement: Landing pages are composed from sections with a clear conversion path.
        behavior: Nine pages render from at least fourteen catalogued sections at 1440 and 390 pixels.
        expected_result: One primary call to action in the first viewport, a repeated call to action and pricing, testimonials, FAQ and contact available.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-009
        task_refs:
          - TASK-007
          - TASK-009
      - id: AC-011
        type: acceptance-criterion
        statement: The advisor returns distinct, explained and deterministic options.
        behavior: recommendDesignOptions runs on at least twelve fixture briefs including insufficient ones.
        expected_result: Two or three distinct options with trade-offs, previews and a reasoned default, stable output, or clarifying questions for insufficient briefs.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-010
        task_refs:
          - TASK-010
          - TASK-011
      - id: AC-012
        type: acceptance-criterion
        statement: The handoff package is complete, regenerable and accepted by the handoff contract.
        behavior: A selection produces the package and an edited design.json is regenerated.
        expected_result: Valid DTCG tokens, CSS variables, component map and states, changed HTML and hash after edits and acceptance by the design handoff validator.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-011
        task_refs:
          - TASK-010
          - TASK-012
      - id: AC-013
        type: acceptance-criterion
        statement: Catalog, renderer, gallery and thumbnails stay synchronized.
        behavior: A consistency test walks every template and variant.
        expected_result: Each has a renderer, gallery entry and current-revision thumbnail, and gallery filters work.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-012
        task_refs:
          - TASK-013
          - TASK-014
      - id: AC-014
        type: acceptance-criterion
        statement: Every template renders cleanly on desktop, tablet and mobile.
        behavior: A browser test renders each template and state at 1440, 768 and 390 pixels.
        expected_result: No horizontal overflow, clipped text, page errors or network requests, with saved screenshots.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-013
        task_refs:
          - TASK-013
      - id: AC-015
        type: acceptance-criterion
        statement: Default templates meet the measured craft profile of their surface.
        behavior: The craft probe scores each default template.
        expected_result: Every measured dimension scores two, and landing pages with expressive themes pass the landing profile.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-013
          - R-014
        task_refs:
          - TASK-013
      - id: AC-016
        type: acceptance-criterion
        statement: Craft rules are surface aware without relaxing accessibility.
        behavior: Rules and the scorer apply ops, dashboard and landing profiles.
        expected_result: Ops and dashboard tropes are rejected, landing expressiveness requires theme declaration and contrast rules are unchanged.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-014
        task_refs:
          - TASK-008
      - id: AC-017
        type: acceptance-criterion
        statement: Rubric v2 scores nine dimensions and never passes unverified work.
        behavior: The scoring function runs with complete, partial and capture-less evidence.
        expected_result: Anchored scores per dimension, separated objective and aesthetic results, not-verified when a required dimension is NOT RUN and no craft score without capture provenance.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-015
        task_refs:
          - TASK-008
      - id: AC-018
        type: acceptance-criterion
        statement: Finding contract v2 enforces complete actionable findings and stays backward compatible.
        behavior: The validator runs on complete, incomplete, external-subject and legacy v1 findings.
        expected_result: Incomplete v2 findings are rejected, external subjects pass and v1 fixtures stay valid.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-016
        task_refs:
          - TASK-008
      - id: AC-019
        type: acceptance-criterion
        statement: The benchmark measures detection quality before and after in CI.
        behavior: The deterministic runner scores at least thirty labelled cases for baseline and current.
        expected_result: Per-class recall, misses, false positives and insufficient-evidence accuracy, current not worse than baseline, recall at least 0.9 on detectable labels and zero false positives on clean cases.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-017
        task_refs:
          - TASK-015
      - id: AC-020
        type: acceptance-criterion
        statement: The coverage matrix records every need before and after.
        behavior: A document test reads the coverage matrix.
        expected_result: Every requested need has a before and after status and a template link.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-018
        task_refs:
          - TASK-016
      - id: AC-021
        type: acceptance-criterion
        statement: Independent reviews are recorded, repaired and re-reviewed.
        behavior: UX and visual accessibility reviewers assess blind before consolidation.
        expected_result: Triaged findings, applied repairs and a re-review with no open blocking finding.
        verification_kind: manual
        blocking: true
        requirement_refs:
          - R-019
        task_refs:
          - TASK-018
      - id: AC-022
        type: acceptance-criterion
        statement: Repository validation and constraints hold.
        behavior: Skill, hygiene, executable reference and end-to-end checks run in CI.
        expected_result: All pass, the design router stays within 8 KiB and no dependency or skill directory is added.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-020
        task_refs:
          - TASK-017
          - TASK-020
          - TASK-021
      - id: AC-023
        type: acceptance-criterion
        statement: Delivery artifacts are published with traceable acceptance criteria.
        behavior: The integration owner creates issues, the pull request and the evidence document.
        expected_result: Linked epic and issues with criteria, a pull request checklist and an evidence document listing fixtures, mocks, limitations and unverified items.
        verification_kind: manual
        blocking: true
        requirement_refs:
          - R-021
        task_refs:
          - TASK-019
      - id: AC-024
        type: acceptance-criterion
        statement: Existing patterns, examples, selection and handoff keep working.
        behavior: Existing library, selection and handoff tests run against the upgraded library.
        expected_result: All 42 legacy variants and 12 examples render and their tests pass.
        verification_kind: automated
        blocking: true
        requirement_refs:
          - R-005
          - R-020
        task_refs:
          - TASK-003
          - TASK-009
          - TASK-013
          - TASK-021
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
        impacted_refs:
          - R-013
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
        impacted_refs:
          - R-011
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
        impacted_refs:
          - R-020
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
        impacted_refs:
          - R-017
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
        downstream_refs:
          - R-001
          - R-002
          - R-003
          - R-004
          - R-005
          - R-006
          - R-007
          - R-008
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        task_refs:
          - TASK-001
          - TASK-003
          - TASK-009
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
            - R-009
            - R-010
            - R-011
            - R-012
            - R-013
            - R-014
            - R-015
            - R-016
            - R-017
            - R-018
            - R-019
            - R-020
            - R-021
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
            - AC-012
            - AC-013
            - AC-014
            - AC-015
            - AC-016
            - AC-017
            - AC-018
            - AC-019
            - AC-020
            - AC-021
            - AC-022
            - AC-023
            - AC-024
            - INV-001
            - INV-002
            - INV-003
            - INV-004
            - INV-005
            - INV-006
            - INV-007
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
        downstream_refs:
          - R-011
          - AC-012
        task_refs:
          - TASK-012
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
        downstream_refs:
          - R-014
          - AC-016
        task_refs:
          - TASK-008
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
        downstream_refs:
          - R-021
          - AC-023
        task_refs:
          - TASK-019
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
        downstream_refs:
          - R-017
          - AC-019
        task_refs:
          - TASK-015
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
        downstream_refs:
          - AC-003
          - AC-006
          - AC-011
          - AC-017
          - AC-018
        task_refs:
          - TASK-002
          - TASK-008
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
        downstream_refs:
          - R-001
          - R-002
        task_refs:
          - TASK-001
          - TASK-004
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
        downstream_refs:
          - R-020
          - AC-022
        task_refs:
          - TASK-017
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
        downstream_refs:
          - R-008
          - AC-009
        task_refs:
          - TASK-006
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
        downstream_refs:
          - R-007
          - AC-008
        task_refs:
          - TASK-005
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
        downstream_refs:
          - R-010
          - AC-011
        task_refs:
          - TASK-011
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
        downstream_refs:
          - R-021
          - AC-023
        task_refs:
          - TASK-019
      - id: INV-001
        type: invariant
        statement: Previews are self-contained and deterministic, make no network request and keep the CSP-hashed script.
        protected_refs:
          - R-004
          - R-013
          - AC-014
        task_refs:
          - TASK-002
          - TASK-009
          - TASK-010
          - TASK-013
        evidence_refs:
          - EVIDENCE-002
          - EVIDENCE-009
          - EVIDENCE-010
          - EVIDENCE-013
      - id: INV-002
        type: invariant
        statement: A preview, selection or score is design feedback and never approval.
        protected_refs:
          - R-010
          - R-011
          - R-015
        task_refs:
          - TASK-010
          - TASK-011
          - TASK-012
          - TASK-018
        evidence_refs:
          - EVIDENCE-010
          - EVIDENCE-011
          - EVIDENCE-012
          - EVIDENCE-018
      - id: INV-003
        type: invariant
        statement: Existing preview inputs, selections, handoffs and review outputs stay valid.
        protected_refs:
          - R-001
          - R-016
          - AC-024
        task_refs:
          - TASK-001
          - TASK-003
          - TASK-008
          - TASK-009
          - TASK-010
          - TASK-012
          - TASK-013
          - TASK-014
          - TASK-021
        evidence_refs:
          - EVIDENCE-001
          - EVIDENCE-003
          - EVIDENCE-008
          - EVIDENCE-009
          - EVIDENCE-010
          - EVIDENCE-012
          - EVIDENCE-013
          - EVIDENCE-014
          - EVIDENCE-021
      - id: INV-004
        type: invariant
        statement: Skill and reference source stays English only and locale neutral.
        protected_refs:
          - R-020
          - AC-022
        task_refs:
          - TASK-003
          - TASK-005
          - TASK-016
          - TASK-017
          - TASK-020
          - TASK-021
        evidence_refs:
          - EVIDENCE-003
          - EVIDENCE-005
          - EVIDENCE-016
          - EVIDENCE-017
          - EVIDENCE-020
          - EVIDENCE-021
      - id: INV-005
        type: invariant
        statement: Every theme on every surface meets the contrast floor.
        protected_refs:
          - R-002
          - R-014
          - AC-002
          - AC-016
        task_refs:
          - TASK-001
          - TASK-004
          - TASK-006
          - TASK-007
          - TASK-009
          - TASK-013
        evidence_refs:
          - EVIDENCE-001
          - EVIDENCE-004
          - EVIDENCE-006
          - EVIDENCE-007
          - EVIDENCE-009
          - EVIDENCE-013
      - id: INV-006
        type: invariant
        statement: Review stays read-only and an unverified dimension never yields a passing verdict.
        protected_refs:
          - R-015
          - R-016
          - AC-017
        task_refs:
          - TASK-008
          - TASK-015
          - TASK-018
          - TASK-019
        evidence_refs:
          - EVIDENCE-008
          - EVIDENCE-015
          - EVIDENCE-018
          - EVIDENCE-019
      - id: INV-007
        type: invariant
        statement: The sdcorejs-design router stays within 8 KiB.
        protected_refs:
          - R-020
          - AC-022
        task_refs:
          - TASK-017
          - TASK-021
        evidence_refs:
          - EVIDENCE-017
          - EVIDENCE-021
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
          - id: R-009
            type: requirement
          - id: R-010
            type: requirement
          - id: R-011
            type: requirement
          - id: R-012
            type: requirement
          - id: R-013
            type: requirement
          - id: R-014
            type: requirement
          - id: R-015
            type: requirement
          - id: R-016
            type: requirement
          - id: R-017
            type: requirement
          - id: R-018
            type: requirement
          - id: R-019
            type: requirement
          - id: R-020
            type: requirement
          - id: R-021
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
          - id: AC-012
            type: acceptance-criterion
          - id: AC-013
            type: acceptance-criterion
          - id: AC-014
            type: acceptance-criterion
          - id: AC-015
            type: acceptance-criterion
          - id: AC-016
            type: acceptance-criterion
          - id: AC-017
            type: acceptance-criterion
          - id: AC-018
            type: acceptance-criterion
          - id: AC-019
            type: acceptance-criterion
          - id: AC-020
            type: acceptance-criterion
          - id: AC-021
            type: acceptance-criterion
          - id: AC-022
            type: acceptance-criterion
          - id: AC-023
            type: acceptance-criterion
          - id: AC-024
            type: acceptance-criterion
          - id: A-001
            type: assumption
          - id: A-002
            type: assumption
          - id: A-003
            type: assumption
          - id: A-004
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
          - id: D-007
            type: decision
          - id: D-008
            type: decision
          - id: D-009
            type: decision
          - id: D-010
            type: decision
          - id: D-011
            type: decision
          - id: D-012
            type: decision
          - id: INV-001
            type: invariant
          - id: INV-002
            type: invariant
          - id: INV-003
            type: invariant
          - id: INV-004
            type: invariant
          - id: INV-005
            type: invariant
          - id: INV-006
            type: invariant
          - id: INV-007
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
          - id: R-009
            type: requirement
          - id: R-010
            type: requirement
          - id: R-011
            type: requirement
          - id: R-012
            type: requirement
          - id: R-013
            type: requirement
          - id: R-014
            type: requirement
          - id: R-015
            type: requirement
          - id: R-016
            type: requirement
          - id: R-017
            type: requirement
          - id: R-018
            type: requirement
          - id: R-019
            type: requirement
          - id: R-020
            type: requirement
          - id: R-021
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
          - id: AC-012
            type: acceptance-criterion
          - id: AC-013
            type: acceptance-criterion
          - id: AC-014
            type: acceptance-criterion
          - id: AC-015
            type: acceptance-criterion
          - id: AC-016
            type: acceptance-criterion
          - id: AC-017
            type: acceptance-criterion
          - id: AC-018
            type: acceptance-criterion
          - id: AC-019
            type: acceptance-criterion
          - id: AC-020
            type: acceptance-criterion
          - id: AC-021
            type: acceptance-criterion
          - id: AC-022
            type: acceptance-criterion
          - id: AC-023
            type: acceptance-criterion
          - id: AC-024
            type: acceptance-criterion
          - id: A-001
            type: assumption
          - id: A-002
            type: assumption
          - id: A-003
            type: assumption
          - id: A-004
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
          - id: D-007
            type: decision
          - id: D-008
            type: decision
          - id: D-009
            type: decision
          - id: D-010
            type: decision
          - id: D-011
            type: decision
          - id: D-012
            type: decision
          - id: INV-001
            type: invariant
          - id: INV-002
            type: invariant
          - id: INV-003
            type: invariant
          - id: INV-004
            type: invariant
          - id: INV-005
            type: invariant
          - id: INV-006
            type: invariant
          - id: INV-007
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
          statement: Theme tokens v2 cover typography, spacing and density, radius, elevation, border, light and dark color roles with status and focus, and chart palettes; v1 themes upgrade with defaults.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-001
            - TASK-004
        - id: R-002
          type: requirement
          statement: The theme catalog ships enterprise, minimal, modern-saas, premium, editorial, creative, dark, high-contrast and data-dense directions that differ measurably and meet contrast; the six legacy themes remain.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-001
            - TASK-004
        - id: R-003
          type: requirement
          statement: Brand customization derives a theme from brand inputs, imports DTCG JSON or CSS variables, adjusts for contrast with a report and rejects invalid values.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-004
        - id: R-004
          type: requirement
          statement: The same layout and content re-render under any theme, with an offline theme switcher in previews and a theme comparison in the gallery.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-009
            - TASK-013
        - id: R-005
          type: requirement
          statement: A composable block system distinguishes template, layout variant, block and theme, and templates reference only catalogued blocks.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-003
            - TASK-009
        - id: R-006
          type: requirement
          statement: Deterministic dependency-free inline SVG chart primitives cover KPI sparkline, trend, comparison, distribution, funnel and drill-down table with text alternatives and theme chart palettes.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-002
            - TASK-006
        - id: R-007
          type: requirement
          statement: Ops portal templates add approval, workflow timeline, task management, calendar, notifications, audit history and roles and permissions, upgrade work queue and kanban, add operational states and ship CRM, ERP, HRM, Sales and Inventory content packs.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-005
            - TASK-009
        - id: R-008
          type: requirement
          statement: Executive, analytics, operations, sales, finance, inventory, customer, project and performance dashboards show KPI, trend, comparison, distribution, attention with next action, funnel where relevant, drill-down and filters.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-006
            - TASK-009
        - id: R-009
          type: requirement
          statement: A landing section library and nine full pages for SaaS, product, corporate, agency, service, e-commerce, portfolio, campaign and lead generation are composed from sections while legacy web patterns keep working.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-007
            - TASK-009
        - id: R-010
          type: requirement
          statement: An advisor turns a structured intent from a natural-language brief into two or three distinct options with trade-offs, previews and a reasoned default, or asks clarifying questions when the intent is insufficient.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-010
            - TASK-011
        - id: R-011
          type: requirement
          statement: A selected option produces an editable handoff package of design.json, DTCG tokens, CSS variables, regenerable preview HTML, component map and state list accepted by the design handoff contract.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-010
            - TASK-012
        - id: R-012
          type: requirement
          statement: Catalog, selector, renderer, gallery, thumbnails and editable previews stay synchronized from one catalog source with gallery filters.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-003
            - TASK-010
            - TASK-013
            - TASK-014
            - TASK-017
        - id: R-013
          type: requirement
          statement: Every template renders verifiably at 1440, 768 and 390 pixels in all relevant states.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-013
        - id: R-014
          type: requirement
          statement: Craft rules apply per surface, strict on ops and dashboards, theme-declared expressiveness on landing, with contrast and accessibility everywhere.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-007
            - TASK-008
            - TASK-013
        - id: R-015
          type: requirement
          statement: A reusable review rubric v2 scores nine dimensions per surface profile for internal and supplied designs, separates objective defects from taste and never passes unverified dimensions.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-008
        - id: R-016
          type: requirement
          statement: An additive finding contract v2 requires evidence reference, viewport, state, severity, impact, fix, re-verification, classification and verification status, accepts external subjects and keeps v1 outputs valid.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-008
        - id: R-017
          type: requirement
          statement: A design review benchmark of clean, seeded-defect and insufficient-evidence designs measures detection, misses, false positives and insufficient-evidence accuracy for baseline and current in CI, with an optional live harness.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-015
        - id: R-018
          type: requirement
          statement: A durable coverage matrix records each need before and after the upgrade.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-016
        - id: R-019
          type: requirement
          statement: Independent UX and visual accessibility reviewers assess blind first, and the integration owner consolidates, repairs and re-reviews.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-018
        - id: R-020
          type: requirement
          statement: English-only source, no new skills, a design router within 8 KiB, synchronized mirrors, no new runtime dependency, backward compatibility and full validation hold.
          source: authoritative-contract
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-003
            - TASK-009
            - TASK-017
            - TASK-020
            - TASK-021
        - id: R-021
          type: requirement
          statement: Delivery includes a GitHub epic and workstream issues, per-phase commits on one branch, one final pull request after user consent and a durable evidence document with limitations.
          source: explicit-user
          status: active
          owner_repository_id: github.com/sdcorejs/sdcorejs-agent
          owner_module_id: null
          task_refs:
            - TASK-019
        - id: AC-001
          type: acceptance-criterion
          statement: The theme v2 schema requires every token group and v1 themes still render.
          behavior: Schema validation runs on every theme and on upgraded v1 themes.
          expected_result: Missing groups are rejected and upgraded legacy themes render.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-001
          task_refs:
            - TASK-001
        - id: AC-002
          type: acceptance-criterion
          statement: Nine directional themes differ measurably and meet contrast.
          behavior: themeDistance and contrast checks run over every theme pair and role pair.
          expected_result: Each pair differs in at least four of eight groups, text pairs reach 4.5 to 1 and high-contrast reaches 7 to 1.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-002
          task_refs:
            - TASK-004
        - id: AC-003
          type: acceptance-criterion
          statement: Brand derivation and token import produce valid themes with reported adjustments.
          behavior: deriveTheme and importTokens run on valid, low-contrast and invalid inputs.
          expected_result: Valid v2 themes, listed contrast adjustments, reported unknown tokens and rejected invalid values.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-003
          task_refs:
            - TASK-004
        - id: AC-004
          type: acceptance-criterion
          statement: Theme switching keeps layout and content.
          behavior: One design.json renders under two themes and the preview switcher toggles themes offline.
          expected_result: Identical text and regions with different computed styles, and a working gallery comparison.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-004
          task_refs:
            - TASK-009
            - TASK-013
        - id: AC-005
          type: acceptance-criterion
          statement: The catalog separates template, layout variant, block and theme.
          behavior: A schema test walks every template composition.
          expected_result: Every referenced block exists and every kind is declared.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-005
          task_refs:
            - TASK-003
            - TASK-009
        - id: AC-006
          type: acceptance-criterion
          statement: Chart primitives are deterministic, proportional and accessible.
          behavior: Each chart type renders fixture data.
          expected_result: SVG with role img, title, description and data table, proportional geometry and theme palette colors.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-006
          task_refs:
            - TASK-002
        - id: AC-007
          type: acceptance-criterion
          statement: Ops templates cover the requested workflows and states.
          behavior: Each new ops template renders data and its declared states.
          expected_result: Approval, workflow timeline, task, work queue, calendar, notifications, audit, roles and kanban render with operational states.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-007
          task_refs:
            - TASK-005
            - TASK-009
        - id: AC-008
          type: acceptance-criterion
          statement: Five domain content packs are consistent and complete.
          behavior: A content test reads each pack and its template bindings.
          expected_result: At least four screens per pack, no placeholders and consistent record identities.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-007
          task_refs:
            - TASK-005
        - id: AC-009
          type: acceptance-criterion
          statement: Nine dashboard types support reading, detection and next action.
          behavior: Each dashboard type renders its regions and charts.
          expected_result: KPI with period and comparison, trend, comparison, distribution, attention with next action, filters, drill-down and funnel where relevant, with labelled units and baselines.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-006
            - R-008
          task_refs:
            - TASK-006
            - TASK-009
        - id: AC-010
          type: acceptance-criterion
          statement: Landing pages are composed from sections with a clear conversion path.
          behavior: Nine pages render from at least fourteen catalogued sections at 1440 and 390 pixels.
          expected_result: One primary call to action in the first viewport, a repeated call to action and pricing, testimonials, FAQ and contact available.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-009
          task_refs:
            - TASK-007
            - TASK-009
        - id: AC-011
          type: acceptance-criterion
          statement: The advisor returns distinct, explained and deterministic options.
          behavior: recommendDesignOptions runs on at least twelve fixture briefs including insufficient ones.
          expected_result: Two or three distinct options with trade-offs, previews and a reasoned default, stable output, or clarifying questions for insufficient briefs.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-010
          task_refs:
            - TASK-010
            - TASK-011
        - id: AC-012
          type: acceptance-criterion
          statement: The handoff package is complete, regenerable and accepted by the handoff contract.
          behavior: A selection produces the package and an edited design.json is regenerated.
          expected_result: Valid DTCG tokens, CSS variables, component map and states, changed HTML and hash after edits and acceptance by the design handoff validator.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-011
          task_refs:
            - TASK-010
            - TASK-012
        - id: AC-013
          type: acceptance-criterion
          statement: Catalog, renderer, gallery and thumbnails stay synchronized.
          behavior: A consistency test walks every template and variant.
          expected_result: Each has a renderer, gallery entry and current-revision thumbnail, and gallery filters work.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-012
          task_refs:
            - TASK-013
            - TASK-014
        - id: AC-014
          type: acceptance-criterion
          statement: Every template renders cleanly on desktop, tablet and mobile.
          behavior: A browser test renders each template and state at 1440, 768 and 390 pixels.
          expected_result: No horizontal overflow, clipped text, page errors or network requests, with saved screenshots.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-013
          task_refs:
            - TASK-013
        - id: AC-015
          type: acceptance-criterion
          statement: Default templates meet the measured craft profile of their surface.
          behavior: The craft probe scores each default template.
          expected_result: Every measured dimension scores two, and landing pages with expressive themes pass the landing profile.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-013
            - R-014
          task_refs:
            - TASK-013
        - id: AC-016
          type: acceptance-criterion
          statement: Craft rules are surface aware without relaxing accessibility.
          behavior: Rules and the scorer apply ops, dashboard and landing profiles.
          expected_result: Ops and dashboard tropes are rejected, landing expressiveness requires theme declaration and contrast rules are unchanged.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-014
          task_refs:
            - TASK-008
        - id: AC-017
          type: acceptance-criterion
          statement: Rubric v2 scores nine dimensions and never passes unverified work.
          behavior: The scoring function runs with complete, partial and capture-less evidence.
          expected_result: Anchored scores per dimension, separated objective and aesthetic results, not-verified when a required dimension is NOT RUN and no craft score without capture provenance.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-015
          task_refs:
            - TASK-008
        - id: AC-018
          type: acceptance-criterion
          statement: Finding contract v2 enforces complete actionable findings and stays backward compatible.
          behavior: The validator runs on complete, incomplete, external-subject and legacy v1 findings.
          expected_result: Incomplete v2 findings are rejected, external subjects pass and v1 fixtures stay valid.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-016
          task_refs:
            - TASK-008
        - id: AC-019
          type: acceptance-criterion
          statement: The benchmark measures detection quality before and after in CI.
          behavior: The deterministic runner scores at least thirty labelled cases for baseline and current.
          expected_result: Per-class recall, misses, false positives and insufficient-evidence accuracy, current not worse than baseline, recall at least 0.9 on detectable labels and zero false positives on clean cases.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-017
          task_refs:
            - TASK-015
        - id: AC-020
          type: acceptance-criterion
          statement: The coverage matrix records every need before and after.
          behavior: A document test reads the coverage matrix.
          expected_result: Every requested need has a before and after status and a template link.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-018
          task_refs:
            - TASK-016
        - id: AC-021
          type: acceptance-criterion
          statement: Independent reviews are recorded, repaired and re-reviewed.
          behavior: UX and visual accessibility reviewers assess blind before consolidation.
          expected_result: Triaged findings, applied repairs and a re-review with no open blocking finding.
          verification_kind: manual
          blocking: true
          requirement_refs:
            - R-019
          task_refs:
            - TASK-018
        - id: AC-022
          type: acceptance-criterion
          statement: Repository validation and constraints hold.
          behavior: Skill, hygiene, executable reference and end-to-end checks run in CI.
          expected_result: All pass, the design router stays within 8 KiB and no dependency or skill directory is added.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-020
          task_refs:
            - TASK-017
            - TASK-020
            - TASK-021
        - id: AC-023
          type: acceptance-criterion
          statement: Delivery artifacts are published with traceable acceptance criteria.
          behavior: The integration owner creates issues, the pull request and the evidence document.
          expected_result: Linked epic and issues with criteria, a pull request checklist and an evidence document listing fixtures, mocks, limitations and unverified items.
          verification_kind: manual
          blocking: true
          requirement_refs:
            - R-021
          task_refs:
            - TASK-019
        - id: AC-024
          type: acceptance-criterion
          statement: Existing patterns, examples, selection and handoff keep working.
          behavior: Existing library, selection and handoff tests run against the upgraded library.
          expected_result: All 42 legacy variants and 12 examples render and their tests pass.
          verification_kind: automated
          blocking: true
          requirement_refs:
            - R-005
            - R-020
          task_refs:
            - TASK-003
            - TASK-009
            - TASK-013
            - TASK-021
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
          impacted_refs:
            - R-013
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
          impacted_refs:
            - R-011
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
          impacted_refs:
            - R-020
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
          impacted_refs:
            - R-017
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
          downstream_refs:
            - R-001
            - R-002
            - R-003
            - R-004
            - R-005
            - R-006
            - R-007
            - R-008
            - R-009
            - R-010
            - R-011
            - R-012
            - R-013
            - R-014
            - R-015
            - R-016
            - R-017
            - R-018
            - R-019
            - R-020
            - R-021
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
            - AC-012
            - AC-013
            - AC-014
            - AC-015
            - AC-016
            - AC-017
            - AC-018
            - AC-019
            - AC-020
            - AC-021
            - AC-022
            - AC-023
            - AC-024
            - INV-001
            - INV-002
            - INV-003
            - INV-004
            - INV-005
            - INV-006
            - INV-007
          task_refs:
            - TASK-001
            - TASK-003
            - TASK-009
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
              - R-009
              - R-010
              - R-011
              - R-012
              - R-013
              - R-014
              - R-015
              - R-016
              - R-017
              - R-018
              - R-019
              - R-020
              - R-021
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
              - AC-012
              - AC-013
              - AC-014
              - AC-015
              - AC-016
              - AC-017
              - AC-018
              - AC-019
              - AC-020
              - AC-021
              - AC-022
              - AC-023
              - AC-024
              - INV-001
              - INV-002
              - INV-003
              - INV-004
              - INV-005
              - INV-006
              - INV-007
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
          downstream_refs:
            - R-011
            - AC-012
          task_refs:
            - TASK-012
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
          downstream_refs:
            - R-014
            - AC-016
          task_refs:
            - TASK-008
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
          downstream_refs:
            - R-021
            - AC-023
          task_refs:
            - TASK-019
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
          downstream_refs:
            - R-017
            - AC-019
          task_refs:
            - TASK-015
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
          downstream_refs:
            - AC-003
            - AC-006
            - AC-011
            - AC-017
            - AC-018
          task_refs:
            - TASK-002
            - TASK-008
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
          downstream_refs:
            - R-001
            - R-002
          task_refs:
            - TASK-001
            - TASK-004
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
          downstream_refs:
            - R-020
            - AC-022
          task_refs:
            - TASK-017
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
          downstream_refs:
            - R-008
            - AC-009
          task_refs:
            - TASK-006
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
          downstream_refs:
            - R-007
            - AC-008
          task_refs:
            - TASK-005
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
          downstream_refs:
            - R-010
            - AC-011
          task_refs:
            - TASK-011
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
          downstream_refs:
            - R-021
            - AC-023
          task_refs:
            - TASK-019
        - id: INV-001
          type: invariant
          statement: Previews are self-contained and deterministic, make no network request and keep the CSP-hashed script.
          protected_refs:
            - R-004
            - R-013
            - AC-014
          task_refs:
            - TASK-002
            - TASK-009
            - TASK-010
            - TASK-013
          evidence_refs:
            - EVIDENCE-002
            - EVIDENCE-009
            - EVIDENCE-010
            - EVIDENCE-013
        - id: INV-002
          type: invariant
          statement: A preview, selection or score is design feedback and never approval.
          protected_refs:
            - R-010
            - R-011
            - R-015
          task_refs:
            - TASK-010
            - TASK-011
            - TASK-012
            - TASK-018
          evidence_refs:
            - EVIDENCE-010
            - EVIDENCE-011
            - EVIDENCE-012
            - EVIDENCE-018
        - id: INV-003
          type: invariant
          statement: Existing preview inputs, selections, handoffs and review outputs stay valid.
          protected_refs:
            - R-001
            - R-016
            - AC-024
          task_refs:
            - TASK-001
            - TASK-003
            - TASK-008
            - TASK-009
            - TASK-010
            - TASK-012
            - TASK-013
            - TASK-014
            - TASK-021
          evidence_refs:
            - EVIDENCE-001
            - EVIDENCE-003
            - EVIDENCE-008
            - EVIDENCE-009
            - EVIDENCE-010
            - EVIDENCE-012
            - EVIDENCE-013
            - EVIDENCE-014
            - EVIDENCE-021
        - id: INV-004
          type: invariant
          statement: Skill and reference source stays English only and locale neutral.
          protected_refs:
            - R-020
            - AC-022
          task_refs:
            - TASK-003
            - TASK-005
            - TASK-016
            - TASK-017
            - TASK-020
            - TASK-021
          evidence_refs:
            - EVIDENCE-003
            - EVIDENCE-005
            - EVIDENCE-016
            - EVIDENCE-017
            - EVIDENCE-020
            - EVIDENCE-021
        - id: INV-005
          type: invariant
          statement: Every theme on every surface meets the contrast floor.
          protected_refs:
            - R-002
            - R-014
            - AC-002
            - AC-016
          task_refs:
            - TASK-001
            - TASK-004
            - TASK-006
            - TASK-007
            - TASK-009
            - TASK-013
          evidence_refs:
            - EVIDENCE-001
            - EVIDENCE-004
            - EVIDENCE-006
            - EVIDENCE-007
            - EVIDENCE-009
            - EVIDENCE-013
        - id: INV-006
          type: invariant
          statement: Review stays read-only and an unverified dimension never yields a passing verdict.
          protected_refs:
            - R-015
            - R-016
            - AC-017
          task_refs:
            - TASK-008
            - TASK-015
            - TASK-018
            - TASK-019
          evidence_refs:
            - EVIDENCE-008
            - EVIDENCE-015
            - EVIDENCE-018
            - EVIDENCE-019
        - id: INV-007
          type: invariant
          statement: The sdcorejs-design router stays within 8 KiB.
          protected_refs:
            - R-020
            - AC-022
          task_refs:
            - TASK-017
            - TASK-021
          evidence_refs:
            - EVIDENCE-017
            - EVIDENCE-021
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
            - id: R-009
              type: requirement
            - id: R-010
              type: requirement
            - id: R-011
              type: requirement
            - id: R-012
              type: requirement
            - id: R-013
              type: requirement
            - id: R-014
              type: requirement
            - id: R-015
              type: requirement
            - id: R-016
              type: requirement
            - id: R-017
              type: requirement
            - id: R-018
              type: requirement
            - id: R-019
              type: requirement
            - id: R-020
              type: requirement
            - id: R-021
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
            - id: AC-012
              type: acceptance-criterion
            - id: AC-013
              type: acceptance-criterion
            - id: AC-014
              type: acceptance-criterion
            - id: AC-015
              type: acceptance-criterion
            - id: AC-016
              type: acceptance-criterion
            - id: AC-017
              type: acceptance-criterion
            - id: AC-018
              type: acceptance-criterion
            - id: AC-019
              type: acceptance-criterion
            - id: AC-020
              type: acceptance-criterion
            - id: AC-021
              type: acceptance-criterion
            - id: AC-022
              type: acceptance-criterion
            - id: AC-023
              type: acceptance-criterion
            - id: AC-024
              type: acceptance-criterion
            - id: A-001
              type: assumption
            - id: A-002
              type: assumption
            - id: A-003
              type: assumption
            - id: A-004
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
            - id: D-007
              type: decision
            - id: D-008
              type: decision
            - id: D-009
              type: decision
            - id: D-010
              type: decision
            - id: D-011
              type: decision
            - id: D-012
              type: decision
            - id: INV-001
              type: invariant
            - id: INV-002
              type: invariant
            - id: INV-003
              type: invariant
            - id: INV-004
              type: invariant
            - id: INV-005
              type: invariant
            - id: INV-006
              type: invariant
            - id: INV-007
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
            - id: R-009
              type: requirement
            - id: R-010
              type: requirement
            - id: R-011
              type: requirement
            - id: R-012
              type: requirement
            - id: R-013
              type: requirement
            - id: R-014
              type: requirement
            - id: R-015
              type: requirement
            - id: R-016
              type: requirement
            - id: R-017
              type: requirement
            - id: R-018
              type: requirement
            - id: R-019
              type: requirement
            - id: R-020
              type: requirement
            - id: R-021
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
            - id: AC-012
              type: acceptance-criterion
            - id: AC-013
              type: acceptance-criterion
            - id: AC-014
              type: acceptance-criterion
            - id: AC-015
              type: acceptance-criterion
            - id: AC-016
              type: acceptance-criterion
            - id: AC-017
              type: acceptance-criterion
            - id: AC-018
              type: acceptance-criterion
            - id: AC-019
              type: acceptance-criterion
            - id: AC-020
              type: acceptance-criterion
            - id: AC-021
              type: acceptance-criterion
            - id: AC-022
              type: acceptance-criterion
            - id: AC-023
              type: acceptance-criterion
            - id: AC-024
              type: acceptance-criterion
            - id: A-001
              type: assumption
            - id: A-002
              type: assumption
            - id: A-003
              type: assumption
            - id: A-004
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
            - id: D-007
              type: decision
            - id: D-008
              type: decision
            - id: D-009
              type: decision
            - id: D-010
              type: decision
            - id: D-011
              type: decision
            - id: D-012
              type: decision
            - id: INV-001
              type: invariant
            - id: INV-002
              type: invariant
            - id: INV-003
              type: invariant
            - id: INV-004
              type: invariant
            - id: INV-005
              type: invariant
            - id: INV-006
              type: invariant
            - id: INV-007
              type: invariant
          tombstones: []
    goals:
      - id: G-001
        statement: Directional theme tokens, brand customization and a composable block foundation exist behind stable public contracts.
        task_refs:
          - TASK-001
          - TASK-002
          - TASK-003
          - TASK-004
      - id: G-002
        statement: Ops, dashboard and landing templates with domain content render in every declared state on every viewport and theme.
        task_refs:
          - TASK-005
          - TASK-006
          - TASK-007
          - TASK-009
          - TASK-013
          - TASK-014
      - id: G-003
        statement: A brief yields two or three distinct previewed options and a selected option yields an editable, regenerable handoff package.
        task_refs:
          - TASK-010
          - TASK-011
          - TASK-012
      - id: G-004
        statement: Design review scores evidence with rubric v2 and finding v2, never passes unverified work, and its detection quality is benchmarked in CI.
        task_refs:
          - TASK-008
          - TASK-015
      - id: G-005
        statement: Coverage, independent review, evidence and repository constraints are recorded and verified before handoff.
        task_refs:
          - TASK-016
          - TASK-017
          - TASK-018
          - TASK-019
          - TASK-020
          - TASK-021
    tasks:
      - id: TASK-001
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies: []
        planned_paths:
          - _refs/design/visual-library/tokens.mjs
          - _refs/design/visual-library/theme.schema.json
          - _refs/design/visual-library/licenses/sdcorejs-agent.txt
          - test/e2e/design-tokens.test.mjs
          - _refs/design/visual-library/sources.json
        planned_evidence:
          - id: EVIDENCE-001
            record_refs:
              - R-001
              - R-002
              - AC-001
              - D-001
              - D-007
              - INV-003
              - INV-005
        justification_refs:
          - R-001
          - R-002
          - D-001
          - D-007
        enforces_invariant_refs:
          - INV-003
          - INV-005
      - id: TASK-002
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-001
        planned_paths:
          - _refs/design/visual-library/charts.mjs
          - test/e2e/design-charts.test.mjs
        planned_evidence:
          - id: EVIDENCE-002
            record_refs:
              - R-006
              - AC-006
              - D-006
              - INV-001
        justification_refs:
          - R-006
          - D-006
        enforces_invariant_refs:
          - INV-001
      - id: TASK-003
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-001
          - TASK-002
        planned_paths:
          - _refs/design/visual-library/render-shared.mjs
          - test/e2e/design-foundation.test.mjs
          - _refs/design/visual-library/library.mjs
        planned_evidence:
          - id: EVIDENCE-003
            record_refs:
              - R-005
              - R-012
              - R-020
              - AC-005
              - AC-024
              - D-001
              - INV-003
              - INV-004
        justification_refs:
          - R-005
          - R-012
          - R-020
          - D-001
        enforces_invariant_refs:
          - INV-003
          - INV-004
      - id: TASK-004
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-001
          - TASK-003
        planned_paths:
          - _refs/design/visual-library/themes/v2
          - _refs/design/visual-library/catalog/themes.json
          - _refs/design/visual-library/brand-tokens.mjs
          - test/e2e/design-themes.test.mjs
        planned_evidence:
          - id: EVIDENCE-004
            record_refs:
              - R-001
              - R-002
              - R-003
              - AC-002
              - AC-003
              - D-007
              - INV-005
        justification_refs:
          - R-001
          - R-002
          - R-003
          - D-007
        enforces_invariant_refs:
          - INV-005
      - id: TASK-005
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-003
        planned_paths:
          - _refs/design/visual-library/blocks-ops.mjs
          - _refs/design/visual-library/styles-ops.mjs
          - _refs/design/visual-library/catalog/ops.json
          - _refs/design/visual-library/content-packs/domains
          - test/e2e/design-ops-templates.test.mjs
        planned_evidence:
          - id: EVIDENCE-005
            record_refs:
              - R-007
              - AC-007
              - AC-008
              - D-010
              - INV-004
        justification_refs:
          - R-007
          - D-010
        enforces_invariant_refs:
          - INV-004
      - id: TASK-006
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-002
          - TASK-003
        planned_paths:
          - _refs/design/visual-library/blocks-dashboard.mjs
          - _refs/design/visual-library/styles-dashboard.mjs
          - _refs/design/visual-library/catalog/dashboard.json
          - _refs/design/visual-library/content-packs/dashboards
          - _refs/design/uiux/dashboards.md
          - test/e2e/design-dashboard-templates.test.mjs
          - _refs/design/uiux/charts.md
        planned_evidence:
          - id: EVIDENCE-006
            record_refs:
              - R-006
              - R-008
              - AC-009
              - D-009
              - INV-005
        justification_refs:
          - R-006
          - R-008
          - D-009
        enforces_invariant_refs:
          - INV-005
      - id: TASK-007
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-003
        planned_paths:
          - _refs/design/visual-library/blocks-web.mjs
          - _refs/design/visual-library/styles-web.mjs
          - _refs/design/visual-library/catalog/web.json
          - _refs/design/visual-library/content-packs/web
          - test/e2e/design-landing-templates.test.mjs
          - _refs/design/uiux/public-web.md
        planned_evidence:
          - id: EVIDENCE-007
            record_refs:
              - R-009
              - R-014
              - AC-010
              - INV-005
        justification_refs:
          - R-009
          - R-014
        enforces_invariant_refs:
          - INV-005
      - id: TASK-008
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-001
          - TASK-003
        planned_paths:
          - _refs/shared/design-review.mjs
          - _refs/shared/review-design-rubric.md
          - test/e2e/design-review-v2.test.mjs
          - _refs/shared/review-contract.mjs
          - _refs/shared/visual-craft.mjs
          - _refs/shared/review-design.md
          - _refs/shared/review-visual-craft.md
          - _refs/shared/review-workflow.md
          - _refs/design/uiux/craft.md
        planned_evidence:
          - id: EVIDENCE-008
            record_refs:
              - R-014
              - R-015
              - R-016
              - AC-016
              - AC-017
              - AC-018
              - D-003
              - D-006
              - INV-003
              - INV-006
        justification_refs:
          - R-014
          - R-015
          - R-016
          - D-003
          - D-006
        enforces_invariant_refs:
          - INV-003
          - INV-006
      - id: TASK-009
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-004
          - TASK-005
          - TASK-006
          - TASK-007
        planned_paths:
          - _refs/design/visual-library/blocks.mjs
          - _refs/design/visual-library/render-template.mjs
          - test/e2e/design-render-template.test.mjs
        planned_evidence:
          - id: EVIDENCE-009
            record_refs:
              - R-004
              - R-005
              - R-007
              - R-008
              - R-009
              - R-020
              - AC-004
              - AC-005
              - AC-007
              - AC-009
              - AC-010
              - AC-024
              - D-001
              - INV-001
              - INV-003
              - INV-005
        justification_refs:
          - R-004
          - R-005
          - R-007
          - R-008
          - R-009
          - R-020
          - D-001
        enforces_invariant_refs:
          - INV-001
          - INV-003
          - INV-005
      - id: TASK-010
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-009
          - TASK-013
        planned_paths:
          - _refs/design/visual-library/selection.mjs
          - _refs/adlc/visual-companion/screen.mjs
          - _refs/adlc/visual-companion/renderer.mjs
          - _refs/adlc/static-visual-composer.mjs
          - test/e2e/visual-companion-runtime.test.mjs
          - test/e2e/static-visual-composer.test.mjs
          - test/e2e/design-selection-v2.test.mjs
        planned_evidence:
          - id: EVIDENCE-010
            record_refs:
              - R-010
              - R-011
              - R-012
              - AC-011
              - AC-012
              - INV-001
              - INV-002
              - INV-003
        justification_refs:
          - R-010
          - R-011
          - R-012
        enforces_invariant_refs:
          - INV-001
          - INV-002
          - INV-003
      - id: TASK-011
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-009
          - TASK-010
        planned_paths:
          - _refs/design/visual-library/advisor.mjs
          - test/e2e/design-advisor.test.mjs
        planned_evidence:
          - id: EVIDENCE-011
            record_refs:
              - R-010
              - AC-011
              - D-011
              - INV-002
        justification_refs:
          - R-010
          - D-011
        enforces_invariant_refs:
          - INV-002
      - id: TASK-012
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-009
          - TASK-010
        planned_paths:
          - _refs/design/visual-library/handoff-package.mjs
          - _refs/shared/design-handoff.mjs
          - _refs/shared/artifact-paths.mjs
          - _refs/shared/artifact-lifecycle.mjs
          - _refs/cleanup/cleanup-engine.mjs
          - _refs/cleanup/offer-policy.mjs
          - _refs/shared/product-ledger.mjs
          - test/e2e/design-handoff-contract.test.mjs
          - test/e2e/artifact-path-convention.test.mjs
          - test/e2e/convention-artifact-lifecycle.test.mjs
          - test/e2e/governed-delivery-integration.test.mjs
          - test/e2e/product-task-breakdown-contract.test.mjs
          - test/e2e/project-context-artifact-lifecycle.test.mjs
        planned_evidence:
          - id: EVIDENCE-012
            record_refs:
              - R-011
              - AC-012
              - D-002
              - INV-002
              - INV-003
        justification_refs:
          - R-011
          - D-002
        enforces_invariant_refs:
          - INV-002
          - INV-003
      - id: TASK-013
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-008
          - TASK-009
        planned_paths:
          - _refs/design/visual-library/gallery.mjs
          - _refs/design/visual-library/thumbnails.mjs
          - _refs/design/visual-library/capture-thumbnails.mjs
          - test/e2e/design-thumbnails.test.mjs
          - test/e2e/design-visual-library.test.mjs
          - test/e2e/design-visual-browser.mjs
        planned_evidence:
          - id: EVIDENCE-013
            record_refs:
              - R-004
              - R-012
              - R-013
              - R-014
              - AC-004
              - AC-013
              - AC-014
              - AC-015
              - AC-024
              - INV-001
              - INV-003
              - INV-005
        justification_refs:
          - R-004
          - R-012
          - R-013
          - R-014
        enforces_invariant_refs:
          - INV-001
          - INV-003
          - INV-005
      - id: TASK-014
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-013
        planned_paths:
          - _refs/design/visual-library/thumbnails
        planned_evidence:
          - id: EVIDENCE-014
            record_refs:
              - R-012
              - AC-013
              - INV-003
        justification_refs:
          - R-012
        enforces_invariant_refs:
          - INV-003
      - id: TASK-015
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-008
          - TASK-009
        planned_paths:
          - authoring/evals/design-review-benchmark
          - test/e2e/design-review-benchmark.test.mjs
        planned_evidence:
          - id: EVIDENCE-015
            record_refs:
              - R-017
              - AC-019
              - D-005
              - INV-006
        justification_refs:
          - R-017
          - D-005
        enforces_invariant_refs:
          - INV-006
      - id: TASK-016
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-009
        planned_paths:
          - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md
          - test/e2e/design-coverage-matrix.test.mjs
        planned_evidence:
          - id: EVIDENCE-016
            record_refs:
              - R-018
              - AC-020
              - INV-004
        justification_refs:
          - R-018
        enforces_invariant_refs:
          - INV-004
      - id: TASK-017
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-008
          - TASK-011
          - TASK-012
          - TASK-014
          - TASK-015
          - TASK-016
        planned_paths:
          - skills/tracks/design/sdcorejs-design.md
          - skills/shared/workflow/review.md
          - _refs/design/uiux/catalog.json
          - _refs/design/uiux/index.md
          - _refs/design/frontend-design.md
          - _refs/design/visual-library/README.md
          - _refs/design/visual-library/thumbnails.md
          - package.json
        planned_evidence:
          - id: EVIDENCE-017
            record_refs:
              - R-020
              - R-012
              - AC-022
              - D-008
              - INV-004
              - INV-007
        justification_refs:
          - R-020
          - R-012
          - D-008
        enforces_invariant_refs:
          - INV-004
          - INV-007
      - id: TASK-018
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-017
        planned_paths:
          - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md
        planned_evidence:
          - id: EVIDENCE-018
            record_refs:
              - R-019
              - AC-021
              - INV-002
              - INV-006
        justification_refs:
          - R-019
        enforces_invariant_refs:
          - INV-002
          - INV-006
      - id: TASK-019
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-018
        planned_paths:
          - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-evidence.md
        planned_evidence:
          - id: EVIDENCE-019
            record_refs:
              - R-021
              - AC-023
              - D-004
              - D-012
              - INV-006
        justification_refs:
          - R-021
          - D-004
          - D-012
        enforces_invariant_refs:
          - INV-006
      - id: TASK-020
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-019
        planned_paths:
          - .claude/skills
          - .claude/_refs
          - plugin/skills
          - plugin/_refs
          - codex/skills
          - .cursor/rules/sdcorejs-agent.mdc
        planned_evidence:
          - id: EVIDENCE-020
            record_refs:
              - R-020
              - AC-022
              - INV-004
        justification_refs:
          - R-020
        enforces_invariant_refs:
          - INV-004
      - id: TASK-021
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        dependencies:
          - TASK-020
        planned_paths:
          - package-lock.json
        planned_evidence:
          - id: EVIDENCE-021
            record_refs:
              - R-020
              - AC-022
              - AC-024
              - INV-003
              - INV-004
              - INV-007
        justification_refs:
          - R-020
        enforces_invariant_refs:
          - INV-003
          - INV-004
          - INV-007
    repository_inventory:
      repositories:
        - repository_id: github.com/sdcorejs/sdcorejs-agent
          existing_paths:
            - _refs/design/visual-library/sources.json
            - _refs/design/visual-library/library.mjs
            - _refs/design/uiux/charts.md
            - _refs/design/uiux/public-web.md
            - _refs/shared/review-contract.mjs
            - _refs/shared/visual-craft.mjs
            - _refs/shared/review-design.md
            - _refs/shared/review-visual-craft.md
            - _refs/shared/review-workflow.md
            - _refs/design/uiux/craft.md
            - _refs/design/visual-library/selection.mjs
            - _refs/adlc/visual-companion/screen.mjs
            - _refs/adlc/visual-companion/renderer.mjs
            - _refs/adlc/static-visual-composer.mjs
            - test/e2e/visual-companion-runtime.test.mjs
            - test/e2e/static-visual-composer.test.mjs
            - _refs/shared/design-handoff.mjs
            - _refs/shared/artifact-paths.mjs
            - _refs/shared/artifact-lifecycle.mjs
            - _refs/cleanup/cleanup-engine.mjs
            - _refs/cleanup/offer-policy.mjs
            - _refs/shared/product-ledger.mjs
            - test/e2e/design-handoff-contract.test.mjs
            - test/e2e/artifact-path-convention.test.mjs
            - test/e2e/convention-artifact-lifecycle.test.mjs
            - test/e2e/governed-delivery-integration.test.mjs
            - test/e2e/product-task-breakdown-contract.test.mjs
            - test/e2e/project-context-artifact-lifecycle.test.mjs
            - _refs/design/visual-library/gallery.mjs
            - _refs/design/visual-library/thumbnails.mjs
            - _refs/design/visual-library/capture-thumbnails.mjs
            - test/e2e/design-thumbnails.test.mjs
            - test/e2e/design-visual-library.test.mjs
            - test/e2e/design-visual-browser.mjs
            - _refs/design/visual-library/thumbnails
            - skills/tracks/design/sdcorejs-design.md
            - skills/shared/workflow/review.md
            - _refs/design/uiux/catalog.json
            - _refs/design/uiux/index.md
            - _refs/design/frontend-design.md
            - _refs/design/visual-library/README.md
            - _refs/design/visual-library/thumbnails.md
            - package.json
            - .claude/skills
            - .claude/_refs
            - plugin/skills
            - plugin/_refs
            - codex/skills
            - .cursor/rules/sdcorejs-agent.mdc
            - package-lock.json
          intended_new_paths:
            - path: _refs/design/visual-library/tokens.mjs
              owner_task_id: TASK-001
            - path: _refs/design/visual-library/theme.schema.json
              owner_task_id: TASK-001
            - path: _refs/design/visual-library/licenses/sdcorejs-agent.txt
              owner_task_id: TASK-001
            - path: test/e2e/design-tokens.test.mjs
              owner_task_id: TASK-001
            - path: _refs/design/visual-library/charts.mjs
              owner_task_id: TASK-002
            - path: test/e2e/design-charts.test.mjs
              owner_task_id: TASK-002
            - path: _refs/design/visual-library/render-shared.mjs
              owner_task_id: TASK-003
            - path: test/e2e/design-foundation.test.mjs
              owner_task_id: TASK-003
            - path: _refs/design/visual-library/themes/v2
              owner_task_id: TASK-004
            - path: _refs/design/visual-library/catalog/themes.json
              owner_task_id: TASK-004
            - path: _refs/design/visual-library/brand-tokens.mjs
              owner_task_id: TASK-004
            - path: test/e2e/design-themes.test.mjs
              owner_task_id: TASK-004
            - path: _refs/design/visual-library/blocks-ops.mjs
              owner_task_id: TASK-005
            - path: _refs/design/visual-library/styles-ops.mjs
              owner_task_id: TASK-005
            - path: _refs/design/visual-library/catalog/ops.json
              owner_task_id: TASK-005
            - path: _refs/design/visual-library/content-packs/domains
              owner_task_id: TASK-005
            - path: test/e2e/design-ops-templates.test.mjs
              owner_task_id: TASK-005
            - path: _refs/design/visual-library/blocks-dashboard.mjs
              owner_task_id: TASK-006
            - path: _refs/design/visual-library/styles-dashboard.mjs
              owner_task_id: TASK-006
            - path: _refs/design/visual-library/catalog/dashboard.json
              owner_task_id: TASK-006
            - path: _refs/design/visual-library/content-packs/dashboards
              owner_task_id: TASK-006
            - path: _refs/design/uiux/dashboards.md
              owner_task_id: TASK-006
            - path: test/e2e/design-dashboard-templates.test.mjs
              owner_task_id: TASK-006
            - path: _refs/design/visual-library/blocks-web.mjs
              owner_task_id: TASK-007
            - path: _refs/design/visual-library/styles-web.mjs
              owner_task_id: TASK-007
            - path: _refs/design/visual-library/catalog/web.json
              owner_task_id: TASK-007
            - path: _refs/design/visual-library/content-packs/web
              owner_task_id: TASK-007
            - path: test/e2e/design-landing-templates.test.mjs
              owner_task_id: TASK-007
            - path: _refs/shared/design-review.mjs
              owner_task_id: TASK-008
            - path: _refs/shared/review-design-rubric.md
              owner_task_id: TASK-008
            - path: test/e2e/design-review-v2.test.mjs
              owner_task_id: TASK-008
            - path: _refs/design/visual-library/blocks.mjs
              owner_task_id: TASK-009
            - path: _refs/design/visual-library/render-template.mjs
              owner_task_id: TASK-009
            - path: test/e2e/design-render-template.test.mjs
              owner_task_id: TASK-009
            - path: test/e2e/design-selection-v2.test.mjs
              owner_task_id: TASK-010
            - path: _refs/design/visual-library/advisor.mjs
              owner_task_id: TASK-011
            - path: test/e2e/design-advisor.test.mjs
              owner_task_id: TASK-011
            - path: _refs/design/visual-library/handoff-package.mjs
              owner_task_id: TASK-012
            - path: authoring/evals/design-review-benchmark
              owner_task_id: TASK-015
            - path: test/e2e/design-review-benchmark.test.mjs
              owner_task_id: TASK-015
            - path: .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md
              owner_task_id: TASK-016
            - path: test/e2e/design-coverage-matrix.test.mjs
              owner_task_id: TASK-016
            - path: .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md
              owner_task_id: TASK-018
            - path: .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-evidence.md
              owner_task_id: TASK-019
    critique_history:
      - round: 1
        checker_version: sdcorejs-plan:goal-backward:v1
        blockers:
          - task-001-justification-r002-unmapped
          - task-003-justification-r020-unmapped
          - task-007-justification-r014-unmapped
          - validation-map-evidence-dangling
        resolved_blockers: []
        unresolved_blockers:
          - task-001-justification-r002-unmapped
          - task-003-justification-r020-unmapped
          - task-007-justification-r014-unmapped
          - validation-map-evidence-dangling
      - round: 2
        checker_version: sdcorejs-plan:goal-backward:v1
        blockers:
          - task-001-justification-r002-unmapped
          - task-003-justification-r020-unmapped
          - task-007-justification-r014-unmapped
          - validation-map-evidence-dangling
        resolved_blockers:
          - task-001-justification-r002-unmapped
          - task-003-justification-r020-unmapped
          - task-007-justification-r014-unmapped
          - validation-map-evidence-dangling
        unresolved_blockers: []
  validation_map:
    - requirement_id: R-001
      acceptance_criterion_id: AC-001
      invariant_refs:
        - INV-003
      risk: theme-schema-and-legacy-upgrade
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-theme-v2-schema-legacy-upgrade
      planned_command: node --test test/e2e/design-tokens.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Missing groups are rejected and upgraded legacy themes render.
      status: covered
      evidence_refs:
        - EVIDENCE-001
        - EVIDENCE-003
        - EVIDENCE-008
        - EVIDENCE-009
        - EVIDENCE-010
        - EVIDENCE-012
        - EVIDENCE-013
        - EVIDENCE-014
        - EVIDENCE-021
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-002
      acceptance_criterion_id: AC-002
      invariant_refs:
        - INV-005
      risk: theme-distinctness-contrast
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-theme-distance-contrast
      planned_command: node --test test/e2e/design-themes.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Each pair differs in at least four of eight groups, text pairs reach 4.5 to 1 and high-contrast reaches 7 to 1.
      status: covered
      evidence_refs:
        - EVIDENCE-001
        - EVIDENCE-004
        - EVIDENCE-006
        - EVIDENCE-007
        - EVIDENCE-009
        - EVIDENCE-013
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-003
      acceptance_criterion_id: AC-003
      invariant_refs: []
      risk: brand-derivation-import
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-brand-derive-import
      planned_command: node --test test/e2e/design-themes.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Valid v2 themes, listed contrast adjustments, reported unknown tokens and rejected invalid values.
      status: covered
      evidence_refs:
        - EVIDENCE-004
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-004
      acceptance_criterion_id: AC-004
      invariant_refs:
        - INV-001
      risk: theme-switch-preserves-content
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - integration
      case_ids:
        - case-theme-switch-static
      planned_command: node --test test/e2e/design-render-template.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Identical text and regions with different computed styles, and a working gallery comparison. Static proof compares rendered text and regions across themes.
      status: covered
      evidence_refs:
        - EVIDENCE-002
        - EVIDENCE-009
        - EVIDENCE-010
        - EVIDENCE-013
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-004
      acceptance_criterion_id: AC-004
      invariant_refs:
        - INV-001
      risk: theme-switch-computed-style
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - browser-e2e
      case_ids:
        - case-theme-switch-browser
      planned_command: npm run test:e2e:design-browser -- .sdcorejs/tmp/design-system-upgrade/browser
      command_source: package.json
      cwd: .
      evidence_class: SUPPLEMENTAL_SMOKE
      automation: automated
      expected_proof: Identical text and regions with different computed styles, and a working gallery comparison. Measured in Chromium with SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH set; a missing browser is reported NOT RUN, never pass.
      status: covered
      evidence_refs:
        - EVIDENCE-002
        - EVIDENCE-009
        - EVIDENCE-010
        - EVIDENCE-013
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-005
      acceptance_criterion_id: AC-005
      invariant_refs: []
      risk: catalog-kinds-and-block-references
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
        - integration
      case_ids:
        - case-catalog-kinds-blocks
      planned_command: node --test test/e2e/design-render-template.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Every referenced block exists and every kind is declared. Fragment validators are unit-tested in design-foundation.test.mjs.
      status: covered
      evidence_refs:
        - EVIDENCE-003
        - EVIDENCE-009
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-006
      acceptance_criterion_id: AC-006
      invariant_refs: []
      risk: chart-determinism-accessibility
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-chart-primitives
      planned_command: node --test test/e2e/design-charts.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: SVG with role img, title, description and data table, proportional geometry and theme palette colors.
      status: covered
      evidence_refs:
        - EVIDENCE-002
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-007
      acceptance_criterion_id: AC-007
      invariant_refs: []
      risk: ops-workflow-coverage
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
        - integration
      case_ids:
        - case-ops-templates-states
      planned_command: node --test test/e2e/design-ops-templates.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Approval, workflow timeline, task, work queue, calendar, notifications, audit, roles and kanban render with operational states. Every template and state also renders in design-render-template.test.mjs.
      status: covered
      evidence_refs:
        - EVIDENCE-005
        - EVIDENCE-009
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-007
      acceptance_criterion_id: AC-008
      invariant_refs: []
      risk: domain-pack-consistency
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-domain-packs
      planned_command: node --test test/e2e/design-ops-templates.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: At least four screens per pack, no placeholders and consistent record identities.
      status: covered
      evidence_refs:
        - EVIDENCE-005
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-008
      acceptance_criterion_id: AC-009
      invariant_refs: []
      risk: dashboard-read-detect-act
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
        - integration
      case_ids:
        - case-dashboard-types
      planned_command: node --test test/e2e/design-dashboard-templates.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: KPI with period and comparison, trend, comparison, distribution, attention with next action, filters, drill-down and funnel where relevant, with labelled units and baselines.
      status: covered
      evidence_refs:
        - EVIDENCE-006
        - EVIDENCE-009
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-009
      acceptance_criterion_id: AC-010
      invariant_refs: []
      risk: landing-conversion-path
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
        - integration
      case_ids:
        - case-landing-pages-cta
      planned_command: node --test test/e2e/design-landing-templates.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: One primary call to action in the first viewport, a repeated call to action and pricing, testimonials, FAQ and contact available.
      status: covered
      evidence_refs:
        - EVIDENCE-007
        - EVIDENCE-009
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-010
      acceptance_criterion_id: AC-011
      invariant_refs:
        - INV-002
      risk: advisor-distinct-deterministic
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-advisor-options
      planned_command: node --test test/e2e/design-advisor.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Two or three distinct options with trade-offs, previews and a reasoned default, stable output, or clarifying questions for insufficient briefs.
      status: covered
      evidence_refs:
        - EVIDENCE-010
        - EVIDENCE-011
        - EVIDENCE-012
        - EVIDENCE-018
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-011
      acceptance_criterion_id: AC-012
      invariant_refs:
        - INV-002
      risk: handoff-package-regenerable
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
        - integration
      case_ids:
        - case-handoff-package
      planned_command: node --test test/e2e/design-handoff-contract.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Valid DTCG tokens, CSS variables, component map and states, changed HTML and hash after edits and acceptance by the design handoff validator.
      status: covered
      evidence_refs:
        - EVIDENCE-010
        - EVIDENCE-011
        - EVIDENCE-012
        - EVIDENCE-018
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-012
      acceptance_criterion_id: AC-013
      invariant_refs: []
      risk: catalog-renderer-gallery-thumbnail-sync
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - integration
      case_ids:
        - case-catalog-sync
      planned_command: npm run test:e2e:design-library
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Each has a renderer, gallery entry and current-revision thumbnail, and gallery filters work.
      status: covered
      evidence_refs:
        - EVIDENCE-013
        - EVIDENCE-014
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-013
      acceptance_criterion_id: AC-014
      invariant_refs:
        - INV-001
      risk: responsive-render-clean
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - browser-e2e
      case_ids:
        - case-viewports-states-browser
      planned_command: npm run test:e2e:design-browser -- .sdcorejs/tmp/design-system-upgrade/browser
      command_source: package.json
      cwd: .
      evidence_class: SUPPLEMENTAL_SMOKE
      automation: automated
      expected_proof: No horizontal overflow, clipped text, page errors or network requests, with saved screenshots. Measured in Chromium with SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH set; a missing browser is reported NOT RUN, never pass.
      status: covered
      evidence_refs:
        - EVIDENCE-002
        - EVIDENCE-009
        - EVIDENCE-010
        - EVIDENCE-013
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-014
      acceptance_criterion_id: AC-015
      invariant_refs:
        - INV-005
      risk: craft-profile-measured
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - browser-e2e
      case_ids:
        - case-craft-profile-browser
      planned_command: npm run test:e2e:design-browser -- .sdcorejs/tmp/design-system-upgrade/browser
      command_source: package.json
      cwd: .
      evidence_class: SUPPLEMENTAL_SMOKE
      automation: automated
      expected_proof: Every measured dimension scores two, and landing pages with expressive themes pass the landing profile. Measured in Chromium with SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH set; a missing browser is reported NOT RUN, never pass.
      status: covered
      evidence_refs:
        - EVIDENCE-001
        - EVIDENCE-004
        - EVIDENCE-006
        - EVIDENCE-007
        - EVIDENCE-009
        - EVIDENCE-013
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-014
      acceptance_criterion_id: AC-016
      invariant_refs:
        - INV-005
      risk: surface-aware-craft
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-craft-surface-profiles
      planned_command: node --test test/e2e/design-review-v2.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Ops and dashboard tropes are rejected, landing expressiveness requires theme declaration and contrast rules are unchanged.
      status: covered
      evidence_refs:
        - EVIDENCE-001
        - EVIDENCE-004
        - EVIDENCE-006
        - EVIDENCE-007
        - EVIDENCE-008
        - EVIDENCE-009
        - EVIDENCE-013
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-015
      acceptance_criterion_id: AC-017
      invariant_refs:
        - INV-002
        - INV-006
      risk: rubric-never-passes-unverified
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-rubric-v2-verdicts
      planned_command: node --test test/e2e/design-review-v2.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Anchored scores per dimension, separated objective and aesthetic results, not-verified when a required dimension is NOT RUN and no craft score without capture provenance.
      status: covered
      evidence_refs:
        - EVIDENCE-008
        - EVIDENCE-010
        - EVIDENCE-011
        - EVIDENCE-012
        - EVIDENCE-015
        - EVIDENCE-018
        - EVIDENCE-019
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-016
      acceptance_criterion_id: AC-018
      invariant_refs:
        - INV-003
        - INV-006
      risk: finding-v2-compatibility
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-finding-v2-contract
      planned_command: node --test test/e2e/design-review-v2.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Incomplete v2 findings are rejected, external subjects pass and v1 fixtures stay valid.
      status: covered
      evidence_refs:
        - EVIDENCE-001
        - EVIDENCE-003
        - EVIDENCE-008
        - EVIDENCE-009
        - EVIDENCE-010
        - EVIDENCE-012
        - EVIDENCE-013
        - EVIDENCE-014
        - EVIDENCE-015
        - EVIDENCE-018
        - EVIDENCE-019
        - EVIDENCE-021
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-017
      acceptance_criterion_id: AC-019
      invariant_refs: []
      risk: benchmark-detection-quality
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - integration
      case_ids:
        - case-review-benchmark
      planned_command: node --test test/e2e/design-review-benchmark.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Per-class recall, misses, false positives and insufficient-evidence accuracy, current not worse than baseline, recall at least 0.9 on detectable labels and zero false positives on clean cases.
      status: covered
      evidence_refs:
        - EVIDENCE-015
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-018
      acceptance_criterion_id: AC-020
      invariant_refs: []
      risk: coverage-matrix-complete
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
      case_ids:
        - case-coverage-matrix
      planned_command: node --test test/e2e/design-coverage-matrix.test.mjs
      command_source: project-doc
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: Every requested need has a before and after status and a template link.
      status: covered
      evidence_refs:
        - EVIDENCE-016
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-019
      acceptance_criterion_id: AC-021
      invariant_refs: []
      risk: independent-review-recorded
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - uat
      case_ids:
        - case-independent-review
      planned_command: null
      command_source: manual
      cwd: .
      evidence_class: SUPPLEMENTAL_SMOKE
      automation: manual
      expected_proof: Triaged findings, applied repairs and a re-review with no open blocking finding.
      status: covered
      evidence_refs:
        - EVIDENCE-018
      rationale: Blind UX and visual accessibility judgement plus triage of disagreements needs independent reviewers and a human-readable record.
      owner: sdcorejs-agent maintainer (session user)
      acknowledgement_required: true
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-020
      acceptance_criterion_id: AC-022
      invariant_refs:
        - INV-004
        - INV-007
      risk: repository-constraints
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - unit
        - integration
      case_ids:
        - case-repository-constraints
      planned_command: npm run test:e2e:repository
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: All pass, the design router stays within 8 KiB and no dependency or skill directory is added. Also npm run check:skills, npm run check:text-hygiene and npm run check:executable-references.
      status: covered
      evidence_refs:
        - EVIDENCE-003
        - EVIDENCE-005
        - EVIDENCE-016
        - EVIDENCE-017
        - EVIDENCE-020
        - EVIDENCE-021
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-021
      acceptance_criterion_id: AC-023
      invariant_refs: []
      risk: delivery-traceability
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - uat
      case_ids:
        - case-delivery-artifacts
      planned_command: null
      command_source: manual
      cwd: .
      evidence_class: SUPPLEMENTAL_SMOKE
      automation: manual
      expected_proof: Linked epic and issues with criteria, a pull request checklist and an evidence document listing fixtures, mocks, limitations and unverified items.
      status: covered
      evidence_refs:
        - EVIDENCE-019
      rationale: Issue, pull request and evidence publication are outward-facing and confirmed by the session user.
      owner: sdcorejs-agent maintainer (session user)
      acknowledgement_required: true
      module_e2e: false
      module_id: null
      owner_repository_id: null
    - requirement_id: R-005
      acceptance_criterion_id: AC-024
      invariant_refs:
        - INV-003
      risk: legacy-compatibility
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
          - R-009
          - R-010
          - R-011
          - R-012
          - R-013
          - R-014
          - R-015
          - R-016
          - R-017
          - R-018
          - R-019
          - R-020
          - R-021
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
          - AC-012
          - AC-013
          - AC-014
          - AC-015
          - AC-016
          - AC-017
          - AC-018
          - AC-019
          - AC-020
          - AC-021
          - AC-022
          - AC-023
          - AC-024
          - INV-001
          - INV-002
          - INV-003
          - INV-004
          - INV-005
          - INV-006
          - INV-007
        approval_ref: D-001
      authorization_boundary: false
      levels:
        - integration
      case_ids:
        - case-legacy-patterns-examples
      planned_command: npm run test:e2e:design-library
      command_source: package.json
      cwd: .
      evidence_class: UNIT
      automation: automated
      expected_proof: All 42 legacy variants and 12 examples render and their tests pass.
      status: covered
      evidence_refs:
        - EVIDENCE-001
        - EVIDENCE-003
        - EVIDENCE-008
        - EVIDENCE-009
        - EVIDENCE-010
        - EVIDENCE-012
        - EVIDENCE-013
        - EVIDENCE-014
        - EVIDENCE-021
      rationale: null
      owner: null
      acknowledgement_required: false
      module_e2e: false
      module_id: null
      owner_repository_id: null
  task_count: 21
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
    - TASK-016
    - TASK-017
    - TASK-018
    - TASK-019
    - TASK-020
    - TASK-021
  gitlink_updates_in_scope: false
  allowed_paths:
    - _refs/design/visual-library/tokens.mjs
    - _refs/design/visual-library/theme.schema.json
    - _refs/design/visual-library/licenses/sdcorejs-agent.txt
    - test/e2e/design-tokens.test.mjs
    - _refs/design/visual-library/sources.json
    - _refs/design/visual-library/charts.mjs
    - test/e2e/design-charts.test.mjs
    - _refs/design/visual-library/render-shared.mjs
    - test/e2e/design-foundation.test.mjs
    - _refs/design/visual-library/library.mjs
    - _refs/design/visual-library/themes/v2
    - _refs/design/visual-library/themes/v2/**
    - _refs/design/visual-library/catalog/themes.json
    - _refs/design/visual-library/brand-tokens.mjs
    - test/e2e/design-themes.test.mjs
    - _refs/design/visual-library/blocks-ops.mjs
    - _refs/design/visual-library/styles-ops.mjs
    - _refs/design/visual-library/catalog/ops.json
    - _refs/design/visual-library/content-packs/domains
    - _refs/design/visual-library/content-packs/domains/**
    - test/e2e/design-ops-templates.test.mjs
    - _refs/design/visual-library/blocks-dashboard.mjs
    - _refs/design/visual-library/styles-dashboard.mjs
    - _refs/design/visual-library/catalog/dashboard.json
    - _refs/design/visual-library/content-packs/dashboards
    - _refs/design/visual-library/content-packs/dashboards/**
    - _refs/design/uiux/dashboards.md
    - test/e2e/design-dashboard-templates.test.mjs
    - _refs/design/uiux/charts.md
    - _refs/design/visual-library/blocks-web.mjs
    - _refs/design/visual-library/styles-web.mjs
    - _refs/design/visual-library/catalog/web.json
    - _refs/design/visual-library/content-packs/web
    - _refs/design/visual-library/content-packs/web/**
    - test/e2e/design-landing-templates.test.mjs
    - _refs/design/uiux/public-web.md
    - _refs/shared/design-review.mjs
    - _refs/shared/review-design-rubric.md
    - test/e2e/design-review-v2.test.mjs
    - _refs/shared/review-contract.mjs
    - _refs/shared/visual-craft.mjs
    - _refs/shared/review-design.md
    - _refs/shared/review-visual-craft.md
    - _refs/shared/review-workflow.md
    - _refs/design/uiux/craft.md
    - _refs/design/visual-library/blocks.mjs
    - _refs/design/visual-library/render-template.mjs
    - test/e2e/design-render-template.test.mjs
    - _refs/design/visual-library/selection.mjs
    - _refs/adlc/visual-companion/screen.mjs
    - _refs/adlc/visual-companion/renderer.mjs
    - _refs/adlc/static-visual-composer.mjs
    - test/e2e/visual-companion-runtime.test.mjs
    - test/e2e/static-visual-composer.test.mjs
    - test/e2e/design-selection-v2.test.mjs
    - _refs/design/visual-library/advisor.mjs
    - test/e2e/design-advisor.test.mjs
    - _refs/design/visual-library/handoff-package.mjs
    - _refs/shared/design-handoff.mjs
    - _refs/shared/artifact-paths.mjs
    - _refs/shared/artifact-lifecycle.mjs
    - _refs/cleanup/cleanup-engine.mjs
    - _refs/cleanup/offer-policy.mjs
    - _refs/shared/product-ledger.mjs
    - test/e2e/design-handoff-contract.test.mjs
    - test/e2e/artifact-path-convention.test.mjs
    - test/e2e/convention-artifact-lifecycle.test.mjs
    - test/e2e/governed-delivery-integration.test.mjs
    - test/e2e/product-task-breakdown-contract.test.mjs
    - test/e2e/project-context-artifact-lifecycle.test.mjs
    - _refs/design/visual-library/gallery.mjs
    - _refs/design/visual-library/thumbnails.mjs
    - _refs/design/visual-library/capture-thumbnails.mjs
    - test/e2e/design-thumbnails.test.mjs
    - test/e2e/design-visual-library.test.mjs
    - test/e2e/design-visual-browser.mjs
    - authoring/evals/design-review-benchmark
    - authoring/evals/design-review-benchmark/**
    - test/e2e/design-review-benchmark.test.mjs
    - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md
    - test/e2e/design-coverage-matrix.test.mjs
    - skills/tracks/design/sdcorejs-design.md
    - skills/shared/workflow/review.md
    - _refs/design/uiux/catalog.json
    - _refs/design/uiux/index.md
    - _refs/design/frontend-design.md
    - _refs/design/visual-library/README.md
    - _refs/design/visual-library/thumbnails.md
    - package.json
    - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md
    - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-evidence.md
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
    - .sdcorejs/tmp/design-system-upgrade/**
  path_operations:
    - path: _refs/design/visual-library/tokens.mjs
      operation: create
      owner_task_id: TASK-001
    - path: _refs/design/visual-library/theme.schema.json
      operation: create
      owner_task_id: TASK-001
    - path: _refs/design/visual-library/licenses/sdcorejs-agent.txt
      operation: create
      owner_task_id: TASK-001
    - path: test/e2e/design-tokens.test.mjs
      operation: create
      owner_task_id: TASK-001
    - path: _refs/design/visual-library/sources.json
      operation: edit
      owner_task_id: TASK-001
    - path: _refs/design/visual-library/charts.mjs
      operation: create
      owner_task_id: TASK-002
    - path: test/e2e/design-charts.test.mjs
      operation: create
      owner_task_id: TASK-002
    - path: _refs/design/visual-library/render-shared.mjs
      operation: create
      owner_task_id: TASK-003
    - path: test/e2e/design-foundation.test.mjs
      operation: create
      owner_task_id: TASK-003
    - path: _refs/design/visual-library/library.mjs
      operation: edit
      owner_task_id: TASK-003
    - path: _refs/design/visual-library/themes/v2
      operation: create
      owner_task_id: TASK-004
    - path: _refs/design/visual-library/catalog/themes.json
      operation: create
      owner_task_id: TASK-004
    - path: _refs/design/visual-library/brand-tokens.mjs
      operation: create
      owner_task_id: TASK-004
    - path: test/e2e/design-themes.test.mjs
      operation: create
      owner_task_id: TASK-004
    - path: _refs/design/visual-library/blocks-ops.mjs
      operation: create
      owner_task_id: TASK-005
    - path: _refs/design/visual-library/styles-ops.mjs
      operation: create
      owner_task_id: TASK-005
    - path: _refs/design/visual-library/catalog/ops.json
      operation: create
      owner_task_id: TASK-005
    - path: _refs/design/visual-library/content-packs/domains
      operation: create
      owner_task_id: TASK-005
    - path: test/e2e/design-ops-templates.test.mjs
      operation: create
      owner_task_id: TASK-005
    - path: _refs/design/visual-library/blocks-dashboard.mjs
      operation: create
      owner_task_id: TASK-006
    - path: _refs/design/visual-library/styles-dashboard.mjs
      operation: create
      owner_task_id: TASK-006
    - path: _refs/design/visual-library/catalog/dashboard.json
      operation: create
      owner_task_id: TASK-006
    - path: _refs/design/visual-library/content-packs/dashboards
      operation: create
      owner_task_id: TASK-006
    - path: _refs/design/uiux/dashboards.md
      operation: create
      owner_task_id: TASK-006
    - path: test/e2e/design-dashboard-templates.test.mjs
      operation: create
      owner_task_id: TASK-006
    - path: _refs/design/uiux/charts.md
      operation: edit
      owner_task_id: TASK-006
    - path: _refs/design/visual-library/blocks-web.mjs
      operation: create
      owner_task_id: TASK-007
    - path: _refs/design/visual-library/styles-web.mjs
      operation: create
      owner_task_id: TASK-007
    - path: _refs/design/visual-library/catalog/web.json
      operation: create
      owner_task_id: TASK-007
    - path: _refs/design/visual-library/content-packs/web
      operation: create
      owner_task_id: TASK-007
    - path: test/e2e/design-landing-templates.test.mjs
      operation: create
      owner_task_id: TASK-007
    - path: _refs/design/uiux/public-web.md
      operation: edit
      owner_task_id: TASK-007
    - path: _refs/shared/design-review.mjs
      operation: create
      owner_task_id: TASK-008
    - path: _refs/shared/review-design-rubric.md
      operation: create
      owner_task_id: TASK-008
    - path: test/e2e/design-review-v2.test.mjs
      operation: create
      owner_task_id: TASK-008
    - path: _refs/shared/review-contract.mjs
      operation: edit
      owner_task_id: TASK-008
    - path: _refs/shared/visual-craft.mjs
      operation: edit
      owner_task_id: TASK-008
    - path: _refs/shared/review-design.md
      operation: edit
      owner_task_id: TASK-008
    - path: _refs/shared/review-visual-craft.md
      operation: edit
      owner_task_id: TASK-008
    - path: _refs/shared/review-workflow.md
      operation: edit
      owner_task_id: TASK-008
    - path: _refs/design/uiux/craft.md
      operation: edit
      owner_task_id: TASK-008
    - path: _refs/design/visual-library/blocks.mjs
      operation: create
      owner_task_id: TASK-009
    - path: _refs/design/visual-library/render-template.mjs
      operation: create
      owner_task_id: TASK-009
    - path: test/e2e/design-render-template.test.mjs
      operation: create
      owner_task_id: TASK-009
    - path: _refs/design/visual-library/selection.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: _refs/adlc/visual-companion/screen.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: _refs/adlc/visual-companion/renderer.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: _refs/adlc/static-visual-composer.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: test/e2e/visual-companion-runtime.test.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: test/e2e/static-visual-composer.test.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: test/e2e/design-selection-v2.test.mjs
      operation: edit
      owner_task_id: TASK-010
    - path: _refs/design/visual-library/advisor.mjs
      operation: create
      owner_task_id: TASK-011
    - path: test/e2e/design-advisor.test.mjs
      operation: create
      owner_task_id: TASK-011
    - path: _refs/design/visual-library/handoff-package.mjs
      operation: create
      owner_task_id: TASK-012
    - path: _refs/shared/design-handoff.mjs
      operation: edit
      owner_task_id: TASK-012
    - path: _refs/shared/artifact-paths.mjs
      operation: edit
      owner_task_id: TASK-012
    - path: _refs/shared/artifact-lifecycle.mjs
      operation: verify-then-edit
      owner_task_id: TASK-012
    - path: _refs/cleanup/cleanup-engine.mjs
      operation: verify-then-edit
      owner_task_id: TASK-012
    - path: _refs/cleanup/offer-policy.mjs
      operation: verify-then-edit
      owner_task_id: TASK-012
    - path: _refs/shared/product-ledger.mjs
      operation: verify-then-edit
      owner_task_id: TASK-012
    - path: test/e2e/design-handoff-contract.test.mjs
      operation: edit
      owner_task_id: TASK-012
    - path: test/e2e/artifact-path-convention.test.mjs
      operation: edit
      owner_task_id: TASK-012
    - path: test/e2e/convention-artifact-lifecycle.test.mjs
      operation: verify-then-edit
      owner_task_id: TASK-012
    - path: test/e2e/governed-delivery-integration.test.mjs
      operation: verify-then-edit
      owner_task_id: TASK-012
    - path: test/e2e/product-task-breakdown-contract.test.mjs
      operation: verify-then-edit
      owner_task_id: TASK-012
    - path: test/e2e/project-context-artifact-lifecycle.test.mjs
      operation: verify-then-edit
      owner_task_id: TASK-012
    - path: _refs/design/visual-library/gallery.mjs
      operation: edit
      owner_task_id: TASK-013
    - path: _refs/design/visual-library/thumbnails.mjs
      operation: edit
      owner_task_id: TASK-013
    - path: _refs/design/visual-library/capture-thumbnails.mjs
      operation: edit
      owner_task_id: TASK-013
    - path: test/e2e/design-thumbnails.test.mjs
      operation: edit
      owner_task_id: TASK-013
    - path: test/e2e/design-visual-library.test.mjs
      operation: edit
      owner_task_id: TASK-013
    - path: test/e2e/design-visual-browser.mjs
      operation: edit
      owner_task_id: TASK-013
    - path: _refs/design/visual-library/thumbnails
      operation: generate
      owner_task_id: TASK-014
    - path: authoring/evals/design-review-benchmark
      operation: create
      owner_task_id: TASK-015
    - path: test/e2e/design-review-benchmark.test.mjs
      operation: create
      owner_task_id: TASK-015
    - path: .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md
      operation: create
      owner_task_id: TASK-016
    - path: test/e2e/design-coverage-matrix.test.mjs
      operation: create
      owner_task_id: TASK-016
    - path: skills/tracks/design/sdcorejs-design.md
      operation: edit
      owner_task_id: TASK-017
    - path: skills/shared/workflow/review.md
      operation: edit
      owner_task_id: TASK-017
    - path: _refs/design/uiux/catalog.json
      operation: edit
      owner_task_id: TASK-017
    - path: _refs/design/uiux/index.md
      operation: edit
      owner_task_id: TASK-017
    - path: _refs/design/frontend-design.md
      operation: edit
      owner_task_id: TASK-017
    - path: _refs/design/visual-library/README.md
      operation: edit
      owner_task_id: TASK-017
    - path: _refs/design/visual-library/thumbnails.md
      operation: edit
      owner_task_id: TASK-017
    - path: package.json
      operation: edit
      owner_task_id: TASK-017
    - path: .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md
      operation: create
      owner_task_id: TASK-018
    - path: .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-evidence.md
      operation: create
      owner_task_id: TASK-019
    - path: .claude/skills
      operation: generate
      owner_task_id: TASK-020
    - path: .claude/_refs
      operation: generate
      owner_task_id: TASK-020
    - path: plugin/skills
      operation: generate
      owner_task_id: TASK-020
    - path: plugin/_refs
      operation: generate
      owner_task_id: TASK-020
    - path: codex/skills
      operation: generate
      owner_task_id: TASK-020
    - path: .cursor/rules/sdcorejs-agent.mdc
      operation: generate
      owner_task_id: TASK-020
    - path: package-lock.json
      operation: verify
      owner_task_id: TASK-021
  prohibited_paths:
    - _refs/design/visual-library/catalog.json
    - _refs/design/visual-library/patterns/**
    - _refs/design/visual-library/themes/arctic-frost.json
    - _refs/design/visual-library/themes/forest-canopy.json
    - _refs/design/visual-library/themes/golden-hour.json
    - _refs/design/visual-library/themes/midnight-galaxy.json
    - _refs/design/visual-library/themes/modern-minimalist.json
    - _refs/design/visual-library/themes/ocean-depths.json
    - _refs/design/visual-library/sample-content.json
    - _refs/design/visual-library/examples/**
    - _refs/design/visual-library/render-pattern.mjs
    - _refs/design/visual-library/render-expanded.mjs
    - _refs/design/visual-library/styles.mjs
    - _refs/design/visual-library/styles-expanded.mjs
    - _refs/design/visual-library/pattern.schema.json
    - _refs/design/visual-library/thumbnails/index.json.bak
    - package-lock.json
    - node_modules/**
    - .env*
    - .sdcorejs/specs/**
    - .sdcorejs/architecture/**
    - .sdcorejs/conventions/**
    - .sdcorejs/plans/**
    - .github/workflows/**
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
    - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md
    - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md
    - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-evidence.md
    - _refs/design/visual-library/README.md
    - _refs/design/visual-library/thumbnails.md
    - .sdcorejs/docs/workflow/2026-12-19-01-28-design-system-upgrade-plan.md
  dependency_changes:
    required: false
    packages: []
    approval_required: false
  package_manifest_changes:
    required: true
    files:
      - package.json
    description: Add the new design test files to the test:e2e:design-library, test:e2e:uiux and test:e2e:repository scripts and add a test:e2e:design-benchmark script. No dependency, version or lockfile change.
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
    not_applicable_reason: Skill-pack workflow. The visual library is offline reference preview tooling inside this repository, not an application frontend with routes, services or runtime state; its module boundaries are fixed by the approved architecture.
  agent_architecture:
    required: false
    conformance_invariant_refs: []
    not_applicable_reason: No AI-agent application runtime; the advisor and benchmark never call a model.
  verification_strategy:
    package_manager: npm
    package_manager_version: npm@10.9.2
    commands_planned:
      - command: node --test test/e2e/design-tokens.test.mjs
        source: planned-new by TASK-001
        proof: Theme v2 schema, legacy upgrade, CSS variables, DTCG export, contrast, themeDistance, themeCraftScale (AC-001).
        availability: planned-new
      - command: node --test test/e2e/design-charts.test.mjs
        source: planned-new by TASK-002
        proof: Chart primitives deterministic, proportional and accessible (AC-006).
        availability: planned-new
      - command: node --test test/e2e/design-foundation.test.mjs
        source: planned-new by TASK-003
        proof: Shared helpers, vocabulary, fragment/template/block/pack/design validators, catalog merge (AC-005, AC-024).
        availability: planned-new
      - command: node --test test/e2e/design-themes.test.mjs
        source: planned-new by TASK-004
        proof: Nine directional themes, distinctness, contrast, brand derivation and import (AC-002, AC-003).
        availability: planned-new
      - command: node --test test/e2e/design-ops-templates.test.mjs
        source: planned-new by TASK-005
        proof: Ops blocks, templates, states and domain packs (AC-007, AC-008).
        availability: planned-new
      - command: node --test test/e2e/design-dashboard-templates.test.mjs
        source: planned-new by TASK-006
        proof: Dashboard layouts and nine dashboard packs (AC-009).
        availability: planned-new
      - command: node --test test/e2e/design-landing-templates.test.mjs
        source: planned-new by TASK-007
        proof: Landing sections, nine pages and conversion path (AC-010).
        availability: planned-new
      - command: node --test test/e2e/design-review-v2.test.mjs
        source: planned-new by TASK-008
        proof: Rubric v2 verdicts, finding v2, surface craft profiles (AC-016, AC-017, AC-018).
        availability: planned-new
      - command: npm run test:e2e:uiux
        source: package.json
        proof: uiux knowledge and visual-craft regressions stay green after TASK-008.
        availability: existing
      - command: npm run test:e2e:review-behavior
        source: package.json
        proof: Review behaviour fixtures stay green after review-contract v2.
        availability: existing
      - command: node --test test/e2e/design-render-template.test.mjs
        source: planned-new by TASK-009
        proof: Every template x variant x state renders deterministically offline, theme switch keeps content, import and literal scans (AC-004 static, AC-005, AC-007, AC-009, AC-010, AC-024).
        availability: planned-new
      - command: node --test test/e2e/design-selection-v2.test.mjs
        source: planned-new by TASK-010
        proof: Design selection entries and hashes (AC-012).
        availability: planned-new
      - command: npm run test:e2e:visual-companion
        source: package.json
        proof: Visual companion design kind, scoped fragments and per-option fallback.
        availability: existing
      - command: node --test test/e2e/design-advisor.test.mjs
        source: planned-new by TASK-011
        proof: Advisor options, distinctness, determinism and clarification (AC-011).
        availability: planned-new
      - command: node --test test/e2e/design-handoff-contract.test.mjs
        source: existing file, extended by TASK-012
        proof: Handoff package and validator acceptance (AC-012).
        availability: existing
      - command: node --test test/e2e/artifact-path-convention.test.mjs
        source: existing file
        proof: Three-level package category and unchanged two-level categories.
        availability: existing
      - command: npm run test:e2e:design-library
        source: package.json
        proof: Catalog, renderer, gallery and thumbnail sync, legacy variants and examples (AC-013, AC-024).
        availability: existing
      - command: npm run test:e2e:design-browser -- .sdcorejs/tmp/design-system-upgrade/browser
        source: package.json
        proof: "1440/768/390 x states: no overflow, clipping, page error or network request; screenshots; craft profile; theme switch computed style (AC-004, AC-014, AC-015). Requires SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH."
        availability: existing-optional
      - command: node _refs/design/visual-library/capture-thumbnails.mjs --catalog-v2 --out .sdcorejs/tmp/design-system-upgrade/thumbnails-v2
        source: planned by TASK-013
        proof: Capture v2 thumbnails for every template variant (AC-013).
        availability: planned-new
      - command: node _refs/design/visual-library/capture-thumbnails.mjs --catalog --out .sdcorejs/tmp/design-system-upgrade/thumbnails-v1
        source: _refs/design/visual-library/thumbnails.md
        proof: Recapture the 42 v1 thumbnails at the new library revision.
        availability: existing-optional
      - command: node --test test/e2e/design-review-benchmark.test.mjs
        source: planned-new by TASK-015
        proof: Benchmark recall, misses, false positives and insufficient-evidence accuracy versus baseline (AC-019).
        availability: planned-new
      - command: node --test test/e2e/design-coverage-matrix.test.mjs
        source: planned-new by TASK-016
        proof: Coverage matrix before/after and resolvable links (AC-020).
        availability: planned-new
      - command: npm run sync:skills
        source: package.json
        proof: Regenerate mirrors at every phase gate (AC-022).
        availability: existing
      - command: npm run check:skills
        source: package.json
        proof: Mirrors match source (AC-022).
        availability: existing
      - command: npm run check:text-hygiene
        source: package.json
        proof: English-only source and mojibake guard (INV-004).
        availability: existing
      - command: npm run check:executable-references
        source: package.json
        proof: Referenced scripts and paths resolve.
        availability: existing
      - command: npm run test:e2e:repository
        source: package.json
        proof: Repository suite including every new design test and router size budget (AC-022).
        availability: existing
      - command: git diff --exit-code 35917d36fa9b67ca56dd0bcf8c1f00a61fabda88 -- package-lock.json
        source: git
        proof: No dependency or lockfile change (AC-022).
        availability: existing
    commands_skipped:
      - candidate: npm test (adds Angular, NestJS and Next.js golden projects)
        reason: Those tracks are untouched; npm run test:e2e:repository covers every changed surface. CI still runs it on the pull request.
      - candidate: Live model benchmark run
        reason: Optional and separately authorized (D-005, B-004); never run in CI and never counted as the deterministic result.
      - candidate: Browser tests and thumbnail capture without Playwright capability
        reason: Reported NOT RUN and the phase 3 commit is blocked; never reported as pass.
    checks: TDD (test first) for tokens, brand-tokens, charts, design-review, finding v2, craft profiles, selection, advisor and handoff package (D-006); post-hoc tests for blocks, templates, content packs and rendering. Each task runs its focused test when it closes. Phase gate = every focused test of the phase plus the existing suites it touches, sync:skills, check:skills and check:text-hygiene, then one commit. Final gate = TASK-021.
    browser_capability:
      playwright_module: C:/Users/Admin/Documents/sdcorejs/portal-template/node_modules/playwright/index.mjs
      chromium_path: C:/Users/Admin/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe
      ci: CI installs playwright-core and Chromium and sets the same environment variables.
  coverage_approach: tdd
  execution_policy: parallel-preferred
  parallel_candidates:
    allowed: true
    units:
      - id: TASK-001
        role: integration
        phase: 1
        objective: "TDD: viết `design-tokens.test.mjs` trước"
        depends_on: []
        estimated_cost: 3
        ownership:
          allowed_paths:
            - _refs/design/visual-library/tokens.mjs
            - _refs/design/visual-library/theme.schema.json
            - _refs/design/visual-library/licenses/sdcorejs-agent.txt
            - test/e2e/design-tokens.test.mjs
            - _refs/design/visual-library/sources.json
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-002
        role: integration
        phase: 1
        objective: 'TDD: `renderChart(spec)` pure theo PC-003 cho `kpi | line | area | bar | grouped-bar | stacked-bar | histogram | donut | funnel`: `<figure>` có SVG `role="img"` + `aria-labelledby`, `<title>`, `<desc>'
        depends_on:
          - TASK-001
        estimated_cost: 2
        ownership:
          allowed_paths:
            - _refs/design/visual-library/charts.mjs
            - test/e2e/design-charts.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-003
        role: integration
        phase: 1
        objective: "`render-shared.mjs` (PC-011): đúng danh sách helper đóng băng (`escapeText`, `button`, `badge`, `sectionHeader`, `emptyHint`, `filterBar`, `dateRange`, `pagination`, `dataTable` có `drill` và ≤ 3 row "
        depends_on:
          - TASK-001
          - TASK-002
        estimated_cost: 3
        ownership:
          allowed_paths:
            - _refs/design/visual-library/render-shared.mjs
            - test/e2e/design-foundation.test.mjs
            - _refs/design/visual-library/library.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-004
        role: Theme
        phase: 2
        objective: 9 theme v2 (`enterprise`, `minimal`, `modern-saas`, `premium`, `editorial`, `creative`, `dark`, `high-contrast`, `data-dense`), font stack hệ thống, mỗi cặp `themeDistance ≥ 4`, chữ đạt 4.5:1 và `high
        depends_on:
          - TASK-001
          - TASK-003
        estimated_cost: 3
        ownership:
          allowed_paths:
            - _refs/design/visual-library/themes/v2
            - _refs/design/visual-library/themes/v2/**
            - _refs/design/visual-library/catalog/themes.json
            - _refs/design/visual-library/brand-tokens.mjs
            - test/e2e/design-themes.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-005
        role: Ops
        phase: 2
        objective: "Block `blk-op-*` và template mới: approval, workflow timeline, task management, `op-work-queue`, calendar/scheduling, `op-kanban`, notifications, audit history, roles & permissions (CRUD, master-detai"
        depends_on:
          - TASK-003
        estimated_cost: 5
        ownership:
          allowed_paths:
            - _refs/design/visual-library/blocks-ops.mjs
            - _refs/design/visual-library/styles-ops.mjs
            - _refs/design/visual-library/catalog/ops.json
            - _refs/design/visual-library/content-packs/domains
            - _refs/design/visual-library/content-packs/domains/**
            - test/e2e/design-ops-templates.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-006
        role: Dashboard
        phase: 2
        objective: Layout `dash-grid`, `dash-narrative`, `dash-monitor` cùng block `blk-dash-*` và 9 pack dashboard (executive, analytics, operations, sales, finance, inventory, customer, project, performance)
        depends_on:
          - TASK-002
          - TASK-003
        estimated_cost: 5
        ownership:
          allowed_paths:
            - _refs/design/visual-library/blocks-dashboard.mjs
            - _refs/design/visual-library/styles-dashboard.mjs
            - _refs/design/visual-library/catalog/dashboard.json
            - _refs/design/visual-library/content-packs/dashboards
            - _refs/design/visual-library/content-packs/dashboards/**
            - _refs/design/uiux/dashboards.md
            - test/e2e/design-dashboard-templates.test.mjs
            - _refs/design/uiux/charts.md
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-007
        role: Landing
        phase: 2
        objective: Thư viện section `blk-web-*` (hero, logo strip, features, how it works, stats, testimonials, case study, pricing, comparison, FAQ, CTA band, contact/lead form, product grid, portfolio grid, footer) và
        depends_on:
          - TASK-003
        estimated_cost: 5
        ownership:
          allowed_paths:
            - _refs/design/visual-library/blocks-web.mjs
            - _refs/design/visual-library/styles-web.mjs
            - _refs/design/visual-library/catalog/web.json
            - _refs/design/visual-library/content-packs/web
            - _refs/design/visual-library/content-packs/web/**
            - test/e2e/design-landing-templates.test.mjs
            - _refs/design/uiux/public-web.md
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-008
        role: Review
        phase: 2
        objective: "TDD: `scoreDesignReview` (PC-007, ưu tiên `not-verified` > `rework` > `polish` > `pass`, ghi chú thẩm mỹ không đổi verdict); finding v2 trong `review-contract.mjs` (PC-008, thứ tự kiểm, subject extern"
        depends_on:
          - TASK-001
          - TASK-003
        estimated_cost: 4
        ownership:
          allowed_paths:
            - _refs/shared/design-review.mjs
            - _refs/shared/review-design-rubric.md
            - test/e2e/design-review-v2.test.mjs
            - _refs/shared/review-contract.mjs
            - _refs/shared/visual-craft.mjs
            - _refs/shared/review-design.md
            - _refs/shared/review-visual-craft.md
            - _refs/shared/review-workflow.md
            - _refs/design/uiux/craft.md
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-009
        role: integration
        phase: 3
        objective: "`blocks.mjs` (chỉ module này import `blocks-*`) và `render-template.mjs` (PC-005, PC-011): `renderDesignDocument`, `renderDesignFragment`, wrapper vùng cho base state, `data-modifiers`, binding JSON p"
        depends_on:
          - TASK-004
          - TASK-005
          - TASK-006
          - TASK-007
        estimated_cost: 4
        ownership:
          allowed_paths:
            - _refs/design/visual-library/blocks.mjs
            - _refs/design/visual-library/render-template.mjs
            - test/e2e/design-render-template.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-010
        role: integration
        phase: 3
        objective: "PC-012: `screen.mjs` thêm kind `design` và option key `pros`/`cons`/`distinctness` (validate qua `validateDesign`); `selection.mjs` sinh entry `design` với `design_sha256` và `editable_preview_sha256`"
        depends_on:
          - TASK-009
          - TASK-013
        estimated_cost: 3
        ownership:
          allowed_paths:
            - _refs/design/visual-library/selection.mjs
            - _refs/adlc/visual-companion/screen.mjs
            - _refs/adlc/visual-companion/renderer.mjs
            - _refs/adlc/static-visual-composer.mjs
            - test/e2e/visual-companion-runtime.test.mjs
            - test/e2e/static-visual-composer.test.mjs
            - test/e2e/design-selection-v2.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-011
        role: integration
        phase: 3
        objective: "TDD `recommendDesignOptions(intent, {limit})` (PC-006): 2–3 option mỗi cặp khác `layout_family` hoặc `themeDistance ≥ 4`, có `pros`/`cons`/`best_when`/`tradeoff`/`distinctness`/`design` đầy đủ, đề xuấ"
        depends_on:
          - TASK-009
          - TASK-010
        estimated_cost: 3
        ownership:
          allowed_paths:
            - _refs/design/visual-library/advisor.mjs
            - test/e2e/design-advisor.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-012
        role: integration
        phase: 3
        objective: "TDD `buildHandoffPackage(design)` (PC-005): `design.json`, `tokens.json` DTCG, `tokens.css`, `preview.html`, `component-map.json`, `states.json`, byte giống hệt với cùng input"
        depends_on:
          - TASK-009
          - TASK-010
        estimated_cost: 4
        ownership:
          allowed_paths:
            - _refs/design/visual-library/handoff-package.mjs
            - _refs/shared/design-handoff.mjs
            - _refs/shared/artifact-paths.mjs
            - _refs/shared/artifact-lifecycle.mjs
            - _refs/cleanup/cleanup-engine.mjs
            - _refs/cleanup/offer-policy.mjs
            - _refs/shared/product-ledger.mjs
            - test/e2e/design-handoff-contract.test.mjs
            - test/e2e/artifact-path-convention.test.mjs
            - test/e2e/convention-artifact-lifecycle.test.mjs
            - test/e2e/governed-delivery-integration.test.mjs
            - test/e2e/product-task-breakdown-contract.test.mjs
            - test/e2e/project-context-artifact-lifecycle.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-013
        role: integration
        phase: 3
        objective: "Gallery: lọc theo profile/domain/job/theme, so sánh theme trên cùng layout và data"
        depends_on:
          - TASK-008
          - TASK-009
        estimated_cost: 4
        ownership:
          allowed_paths:
            - _refs/design/visual-library/gallery.mjs
            - _refs/design/visual-library/thumbnails.mjs
            - _refs/design/visual-library/capture-thumbnails.mjs
            - test/e2e/design-thumbnails.test.mjs
            - test/e2e/design-visual-library.test.mjs
            - test/e2e/design-visual-browser.mjs
            - .sdcorejs/tmp/design-system-upgrade/browser/**
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-014
        role: integration
        phase: 3
        objective: Chụp thumbnail v2 (`--catalog-v2 --out .sdcorejs/tmp/design-system-upgrade/thumbnails-v2`) và chụp lại 42 thumbnail v1 (`--catalog --out .sdcorejs/tmp/design-system-upgrade/thumbnails-v1`) với `SDCORE
        depends_on:
          - TASK-013
        estimated_cost: 2
        ownership:
          allowed_paths:
            - _refs/design/visual-library/thumbnails
            - _refs/design/visual-library/thumbnails/**
            - _refs/design/visual-library/thumbnails/**
            - .sdcorejs/tmp/design-system-upgrade/thumbnails-v1/**
            - .sdcorejs/tmp/design-system-upgrade/thumbnails-v2/**
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-015
        role: Benchmark
        phase: 3
        objective: "Corpus PC-010: ca `clean`, `defect` (lỗi gieo có label `{rubric_dimension, rule_id, target, detectable}`) và `insufficient` cho cả ba profile; runner tất định đo recall theo class, miss, false positiv"
        depends_on:
          - TASK-008
          - TASK-009
        estimated_cost: 4
        ownership:
          allowed_paths:
            - authoring/evals/design-review-benchmark
            - authoring/evals/design-review-benchmark/**
            - test/e2e/design-review-benchmark.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-016
        role: integration
        phase: 3
        objective: "Ma trận coverage bền: mỗi nhu cầu trong yêu cầu gốc (ops, dashboard, landing, theme, review, benchmark) có trạng thái trước (tại `35917d36`) và sau, kèm link template/block/pack id"
        depends_on:
          - TASK-009
        estimated_cost: 2
        ownership:
          allowed_paths:
            - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md
            - test/e2e/design-coverage-matrix.test.mjs
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-017
        role: integration
        phase: 3
        objective: Router design nêu luồng brief → advisor → chọn theme → tuỳ biến brand → gói bàn giao, vẫn < 8192 byte (thay câu, không thêm)
        depends_on:
          - TASK-008
          - TASK-011
          - TASK-012
          - TASK-014
          - TASK-015
          - TASK-016
        estimated_cost: 2
        ownership:
          allowed_paths:
            - skills/tracks/design/sdcorejs-design.md
            - skills/shared/workflow/review.md
            - _refs/design/uiux/catalog.json
            - _refs/design/uiux/index.md
            - _refs/design/frontend-design.md
            - _refs/design/visual-library/README.md
            - _refs/design/visual-library/thumbnails.md
            - package.json
          prohibited_paths:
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
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-018
        role: integration
        phase: 4
        objective: "Hai reviewer độc lập, chỉ đọc: UX và Visual/Accessibility"
        depends_on:
          - TASK-017
        estimated_cost: 4
        ownership:
          allowed_paths:
            - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md
            - .sdcorejs/tmp/design-system-upgrade/review/**
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-019
        role: integration
        phase: 5
        objective: "Hồ sơ bằng chứng: link epic #153 và issue #147–#152 với AC; checklist AC cho mô tả PR; số đo benchmark trước/sau; sha256 screenshot và đường dẫn gallery; danh sách fixture, mock, giới hạn và mục chưa "
        depends_on:
          - TASK-018
        estimated_cost: 2
        ownership:
          allowed_paths:
            - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-evidence.md
          prohibited_paths:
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
            - package.json
            - package-lock.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-020
        role: integration
        phase: 5
        objective: "`npm run sync:skills` sinh lại mirror; integration owner cũng chạy lệnh này ở cổng cuối của mỗi phase trước khi commit"
        depends_on:
          - TASK-019
        estimated_cost: 1
        ownership:
          allowed_paths:
            - .claude/skills
            - .claude/_refs
            - plugin/skills
            - plugin/_refs
            - codex/skills
            - .cursor/rules/sdcorejs-agent.mdc
          prohibited_paths:
            - node_modules/**
            - package-lock.json
            - .env*
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
      - id: TASK-021
        role: integration
        phase: 5
        objective: "Cổng cuối: `npm run check:skills`, `npm run check:text-hygiene`, `npm run check:executable-references`, `npm run test:e2e:repository`, `npm run test:e2e:design-browser -- .sdcorejs/tmp/design-system-u"
        depends_on:
          - TASK-020
        estimated_cost: 2
        ownership:
          allowed_paths:
            - package-lock.json
            - .sdcorejs/tmp/design-system-upgrade/browser-final/**
          prohibited_paths:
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
            - package.json
            - node_modules/**
            - .env*
            - .sdcorejs/specs/**
            - .sdcorejs/architecture/**
            - .sdcorejs/plans/**
          exclusive_resources: []
          shared_readonly_resources:
            - approved-spec
            - approved-architecture
            - approved-plan
    shared_files:
      - path: package.json
        owner_task_id: TASK-017
        coordination_strategy: Single owner; script lines only. Earlier tasks run tests with node --test.
      - path: _refs/design/visual-library/library.mjs
        owner_task_id: TASK-003
        coordination_strategy: Foundation owner; authors request vocabulary additions from the integration owner.
      - path: _refs/design/visual-library/sources.json
        owner_task_id: TASK-001
        coordination_strategy: Integration owner adds every new source entry on request.
      - path: skills/tracks/design/sdcorejs-design.md
        owner_task_id: TASK-017
        coordination_strategy: Single owner; must stay below 8192 bytes.
      - path: _refs/design/visual-library/thumbnails/**
        owner_task_id: TASK-014
        coordination_strategy: Generated from the final renderer only; never edited by hand.
      - path: .sdcorejs/tmp/design-system-upgrade/**
        owner_task_id: TASK-013
        coordination_strategy: Local-only scratch output, one subfolder per task (browser, thumbnails-v1, thumbnails-v2, review, browser-final). Chromium is used only by TASK-013, TASK-014, TASK-018 and TASK-021, which form one dependency chain and never run at the same time.
      - path: .claude/** plugin/** codex/** .cursor/**
        owner_task_id: TASK-020
        coordination_strategy: Generated by npm run sync:skills, run only by the integration owner at each phase gate; workers never write mirrors.
  merge_policy:
    branch: feat/design-system-upgrade
    commit_policy: One verified commit per phase on this branch (D-004). No push and no pull request without explicit user consent.
    waves:
      - id: PHASE-1
        tasks:
          - TASK-001
          - TASK-002
          - TASK-003
        requires: []
        merge_blocker: null
      - id: PHASE-2
        tasks:
          - TASK-004
          - TASK-005
          - TASK-006
          - TASK-007
          - TASK-008
        requires:
          - PHASE-1
        merge_blocker: null
      - id: PHASE-3
        tasks:
          - TASK-009
          - TASK-010
          - TASK-011
          - TASK-012
          - TASK-013
          - TASK-014
          - TASK-015
          - TASK-016
          - TASK-017
        requires:
          - PHASE-2
        merge_blocker: Browser run and thumbnail capture completed; a NOT RUN result blocks the phase 3 commit.
      - id: PHASE-4
        tasks:
          - TASK-018
        requires:
          - PHASE-3
        merge_blocker: null
      - id: PHASE-5
        tasks:
          - TASK-019
          - TASK-020
          - TASK-021
        requires:
          - PHASE-4
        merge_blocker: null
    rollback: Revert the phase commit. An author wave rolls back by restoring the prior module, which the foundation never imports at load time.
  repository_plan:
    schema_version: 1
    repositories:
      - repository_id: github.com/sdcorejs/sdcorejs-agent
        role: standalone
        module_id: null
        available: true
        writable: true
        root: .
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
          - _refs/design/visual-library/tokens.mjs
        prohibited_paths: &a2
          - _refs/design/visual-library/catalog.json
          - _refs/design/visual-library/patterns/**
          - _refs/design/visual-library/themes/arctic-frost.json
          - _refs/design/visual-library/themes/forest-canopy.json
          - _refs/design/visual-library/themes/golden-hour.json
          - _refs/design/visual-library/themes/midnight-galaxy.json
          - _refs/design/visual-library/themes/modern-minimalist.json
          - _refs/design/visual-library/themes/ocean-depths.json
          - _refs/design/visual-library/sample-content.json
          - _refs/design/visual-library/examples/**
          - _refs/design/visual-library/render-pattern.mjs
          - _refs/design/visual-library/render-expanded.mjs
          - _refs/design/visual-library/styles.mjs
          - _refs/design/visual-library/styles-expanded.mjs
          - _refs/design/visual-library/pattern.schema.json
          - _refs/design/visual-library/thumbnails/index.json.bak
          - package-lock.json
          - node_modules/**
          - .env*
          - .sdcorejs/specs/**
          - .sdcorejs/architecture/**
          - .sdcorejs/conventions/**
          - .sdcorejs/plans/**
          - .github/workflows/**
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
        semantic_scope: repository
        depends_on: []
      - id: TASK-001-PATH-002
        task_id: TASK-001
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/theme.schema.json
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on: []
      - id: TASK-001-PATH-003
        task_id: TASK-001
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/licenses/sdcorejs-agent.txt
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on: []
      - id: TASK-001-PATH-004
        task_id: TASK-001
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-tokens.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on: []
      - id: TASK-001-PATH-005
        task_id: TASK-001
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/sources.json
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on: []
      - id: TASK-002-PATH-001
        task_id: TASK-002
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/charts.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
      - id: TASK-002-PATH-002
        task_id: TASK-002
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-charts.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
      - id: TASK-003-PATH-001
        task_id: TASK-003
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/render-shared.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-002-PATH-001
      - id: TASK-003-PATH-002
        task_id: TASK-003
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-foundation.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-002-PATH-001
      - id: TASK-003-PATH-003
        task_id: TASK-003
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/library.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-002-PATH-001
      - id: TASK-004-PATH-001
        task_id: TASK-004
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/themes/v2
          - _refs/design/visual-library/themes/v2/**
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-004-PATH-002
        task_id: TASK-004
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/catalog/themes.json
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-004-PATH-003
        task_id: TASK-004
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/brand-tokens.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-004-PATH-004
        task_id: TASK-004
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-themes.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-005-PATH-001
        task_id: TASK-005
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/blocks-ops.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-005-PATH-002
        task_id: TASK-005
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/styles-ops.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-005-PATH-003
        task_id: TASK-005
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/catalog/ops.json
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-005-PATH-004
        task_id: TASK-005
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/content-packs/domains
          - _refs/design/visual-library/content-packs/domains/**
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-005-PATH-005
        task_id: TASK-005
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-ops-templates.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-006-PATH-001
        task_id: TASK-006
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/blocks-dashboard.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-002-PATH-001
          - TASK-003-PATH-001
      - id: TASK-006-PATH-002
        task_id: TASK-006
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/styles-dashboard.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-002-PATH-001
          - TASK-003-PATH-001
      - id: TASK-006-PATH-003
        task_id: TASK-006
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/catalog/dashboard.json
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-002-PATH-001
          - TASK-003-PATH-001
      - id: TASK-006-PATH-004
        task_id: TASK-006
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/content-packs/dashboards
          - _refs/design/visual-library/content-packs/dashboards/**
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-002-PATH-001
          - TASK-003-PATH-001
      - id: TASK-006-PATH-005
        task_id: TASK-006
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/uiux/dashboards.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-002-PATH-001
          - TASK-003-PATH-001
      - id: TASK-006-PATH-006
        task_id: TASK-006
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-dashboard-templates.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-002-PATH-001
          - TASK-003-PATH-001
      - id: TASK-006-PATH-007
        task_id: TASK-006
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/uiux/charts.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-002-PATH-001
          - TASK-003-PATH-001
      - id: TASK-007-PATH-001
        task_id: TASK-007
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/blocks-web.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-007-PATH-002
        task_id: TASK-007
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/styles-web.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-007-PATH-003
        task_id: TASK-007
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/catalog/web.json
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-007-PATH-004
        task_id: TASK-007
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/content-packs/web
          - _refs/design/visual-library/content-packs/web/**
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-007-PATH-005
        task_id: TASK-007
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-landing-templates.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-007-PATH-006
        task_id: TASK-007
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/uiux/public-web.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-003-PATH-001
      - id: TASK-008-PATH-001
        task_id: TASK-008
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/design-review.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-008-PATH-002
        task_id: TASK-008
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/review-design-rubric.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-008-PATH-003
        task_id: TASK-008
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-review-v2.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-008-PATH-004
        task_id: TASK-008
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/review-contract.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-008-PATH-005
        task_id: TASK-008
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/visual-craft.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-008-PATH-006
        task_id: TASK-008
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/review-design.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-008-PATH-007
        task_id: TASK-008
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/review-visual-craft.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-008-PATH-008
        task_id: TASK-008
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/review-workflow.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-008-PATH-009
        task_id: TASK-008
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/uiux/craft.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-001-PATH-001
          - TASK-003-PATH-001
      - id: TASK-009-PATH-001
        task_id: TASK-009
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/blocks.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-004-PATH-001
          - TASK-005-PATH-001
          - TASK-006-PATH-001
          - TASK-007-PATH-001
      - id: TASK-009-PATH-002
        task_id: TASK-009
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/render-template.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-004-PATH-001
          - TASK-005-PATH-001
          - TASK-006-PATH-001
          - TASK-007-PATH-001
      - id: TASK-009-PATH-003
        task_id: TASK-009
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-render-template.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-004-PATH-001
          - TASK-005-PATH-001
          - TASK-006-PATH-001
          - TASK-007-PATH-001
      - id: TASK-010-PATH-001
        task_id: TASK-010
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/selection.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-013-PATH-001
      - id: TASK-010-PATH-002
        task_id: TASK-010
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/adlc/visual-companion/screen.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-013-PATH-001
      - id: TASK-010-PATH-003
        task_id: TASK-010
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/adlc/visual-companion/renderer.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-013-PATH-001
      - id: TASK-010-PATH-004
        task_id: TASK-010
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/adlc/static-visual-composer.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-013-PATH-001
      - id: TASK-010-PATH-005
        task_id: TASK-010
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/visual-companion-runtime.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-013-PATH-001
      - id: TASK-010-PATH-006
        task_id: TASK-010
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/static-visual-composer.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-013-PATH-001
      - id: TASK-010-PATH-007
        task_id: TASK-010
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-selection-v2.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-013-PATH-001
      - id: TASK-011-PATH-001
        task_id: TASK-011
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/advisor.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-011-PATH-002
        task_id: TASK-011
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-advisor.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-001
        task_id: TASK-012
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/handoff-package.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-002
        task_id: TASK-012
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/design-handoff.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-003
        task_id: TASK-012
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/artifact-paths.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-004
        task_id: TASK-012
        action: VERIFY-THEN-EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/artifact-lifecycle.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-005
        task_id: TASK-012
        action: VERIFY-THEN-EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/cleanup/cleanup-engine.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-006
        task_id: TASK-012
        action: VERIFY-THEN-EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/cleanup/offer-policy.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-007
        task_id: TASK-012
        action: VERIFY-THEN-EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/shared/product-ledger.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-008
        task_id: TASK-012
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-handoff-contract.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-009
        task_id: TASK-012
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/artifact-path-convention.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-010
        task_id: TASK-012
        action: VERIFY-THEN-EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/convention-artifact-lifecycle.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-011
        task_id: TASK-012
        action: VERIFY-THEN-EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/governed-delivery-integration.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-012
        task_id: TASK-012
        action: VERIFY-THEN-EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/product-task-breakdown-contract.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-012-PATH-013
        task_id: TASK-012
        action: VERIFY-THEN-EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/project-context-artifact-lifecycle.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
          - TASK-010-PATH-001
      - id: TASK-013-PATH-001
        task_id: TASK-013
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/gallery.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-009-PATH-001
      - id: TASK-013-PATH-002
        task_id: TASK-013
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/thumbnails.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-009-PATH-001
      - id: TASK-013-PATH-003
        task_id: TASK-013
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/capture-thumbnails.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-009-PATH-001
      - id: TASK-013-PATH-004
        task_id: TASK-013
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-thumbnails.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-009-PATH-001
      - id: TASK-013-PATH-005
        task_id: TASK-013
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-visual-library.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-009-PATH-001
      - id: TASK-013-PATH-006
        task_id: TASK-013
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-visual-browser.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-009-PATH-001
      - id: TASK-014-PATH-001
        task_id: TASK-014
        action: GENERATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/thumbnails
          - _refs/design/visual-library/thumbnails/**
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-013-PATH-001
      - id: TASK-015-PATH-001
        task_id: TASK-015
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - authoring/evals/design-review-benchmark
          - authoring/evals/design-review-benchmark/**
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-009-PATH-001
      - id: TASK-015-PATH-002
        task_id: TASK-015
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-review-benchmark.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-009-PATH-001
      - id: TASK-016-PATH-001
        task_id: TASK-016
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
      - id: TASK-016-PATH-002
        task_id: TASK-016
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - test/e2e/design-coverage-matrix.test.mjs
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-009-PATH-001
      - id: TASK-017-PATH-001
        task_id: TASK-017
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - skills/tracks/design/sdcorejs-design.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-011-PATH-001
          - TASK-012-PATH-001
          - TASK-014-PATH-001
          - TASK-015-PATH-001
          - TASK-016-PATH-001
      - id: TASK-017-PATH-002
        task_id: TASK-017
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - skills/shared/workflow/review.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-011-PATH-001
          - TASK-012-PATH-001
          - TASK-014-PATH-001
          - TASK-015-PATH-001
          - TASK-016-PATH-001
      - id: TASK-017-PATH-003
        task_id: TASK-017
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/uiux/catalog.json
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-011-PATH-001
          - TASK-012-PATH-001
          - TASK-014-PATH-001
          - TASK-015-PATH-001
          - TASK-016-PATH-001
      - id: TASK-017-PATH-004
        task_id: TASK-017
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/uiux/index.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-011-PATH-001
          - TASK-012-PATH-001
          - TASK-014-PATH-001
          - TASK-015-PATH-001
          - TASK-016-PATH-001
      - id: TASK-017-PATH-005
        task_id: TASK-017
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/frontend-design.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-011-PATH-001
          - TASK-012-PATH-001
          - TASK-014-PATH-001
          - TASK-015-PATH-001
          - TASK-016-PATH-001
      - id: TASK-017-PATH-006
        task_id: TASK-017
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
          - TASK-011-PATH-001
          - TASK-012-PATH-001
          - TASK-014-PATH-001
          - TASK-015-PATH-001
          - TASK-016-PATH-001
      - id: TASK-017-PATH-007
        task_id: TASK-017
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - _refs/design/visual-library/thumbnails.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-011-PATH-001
          - TASK-012-PATH-001
          - TASK-014-PATH-001
          - TASK-015-PATH-001
          - TASK-016-PATH-001
      - id: TASK-017-PATH-008
        task_id: TASK-017
        action: EDIT
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - package.json
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-008-PATH-001
          - TASK-011-PATH-001
          - TASK-012-PATH-001
          - TASK-014-PATH-001
          - TASK-015-PATH-001
          - TASK-016-PATH-001
      - id: TASK-018-PATH-001
        task_id: TASK-018
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-017-PATH-001
      - id: TASK-019-PATH-001
        task_id: TASK-019
        action: CREATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - .sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-evidence.md
        prohibited_paths: *a2
        semantic_scope: repository
        depends_on:
          - TASK-018-PATH-001
      - id: TASK-020-PATH-001
        task_id: TASK-020
        action: GENERATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - .claude/skills
        prohibited_paths:
          - node_modules/**
          - package-lock.json
          - .env*
        semantic_scope: repository
        depends_on:
          - TASK-019-PATH-001
      - id: TASK-020-PATH-002
        task_id: TASK-020
        action: GENERATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - .claude/_refs
        prohibited_paths:
          - node_modules/**
          - package-lock.json
          - .env*
        semantic_scope: repository
        depends_on:
          - TASK-019-PATH-001
      - id: TASK-020-PATH-003
        task_id: TASK-020
        action: GENERATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - plugin/skills/**
        prohibited_paths:
          - node_modules/**
          - package-lock.json
          - .env*
        semantic_scope: repository
        depends_on:
          - TASK-019-PATH-001
      - id: TASK-020-PATH-004
        task_id: TASK-020
        action: GENERATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - plugin/_refs/**
        prohibited_paths:
          - node_modules/**
          - package-lock.json
          - .env*
        semantic_scope: repository
        depends_on:
          - TASK-019-PATH-001
      - id: TASK-020-PATH-005
        task_id: TASK-020
        action: GENERATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - codex/skills/**
        prohibited_paths:
          - node_modules/**
          - package-lock.json
          - .env*
        semantic_scope: repository
        depends_on:
          - TASK-019-PATH-001
      - id: TASK-020-PATH-006
        task_id: TASK-020
        action: GENERATE
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - .cursor/rules/sdcorejs-agent.mdc
        prohibited_paths:
          - node_modules/**
          - package-lock.json
          - .env*
        semantic_scope: repository
        depends_on:
          - TASK-019-PATH-001
      - id: TASK-021-PATH-001
        task_id: TASK-021
        action: VERIFY
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        git_roots:
          - github.com/sdcorejs/sdcorejs-agent
        allowed_paths:
          - package-lock.json
        prohibited_paths:
          - node_modules/**
          - .env*
        semantic_scope: repository
        depends_on:
          - TASK-020-PATH-001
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
    revision: 1
    supersedes: null
    change_reason: null
```
