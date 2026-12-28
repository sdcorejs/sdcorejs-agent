# Design system upgrade - coverage matrix

Durable coverage record for TASK-016 (AC-020) of the approved plan
`.sdcorejs/plans/workflow/2026-12-19-01-28-design-system-upgrade.md`.
"Before" is the library at commit `35917d36`; "After" is this branch.
Every id in the **Catalog ids** column must exist in `loadCatalogV2()` or
`loadContentPacks()`; `test/e2e/design-coverage-matrix.test.mjs` enforces it,
together with the totals below.

## Totals

| Measure | Before | After |
|---|---|---|
| Templates | 22 | 52 |
| Layout variants | 42 | 95 |
| Blocks | 0 | 50 |
| Content packs | 0 | 23 |
| Themes | 6 | 15 |

Legacy templates and variants keep rendering unchanged (AC-024); the new
templates add domain content packs, declared states and theme v2 tokens.

## Matrix

| Id | Area | Need | Before (35917d36) | After | Catalog ids | Evidence |
|---|---|---|---|---|---|---|
| COV-01 | ops | CRUD list and browse | Legacy list pattern with generic sample content | Block-rendered record list (standard and summary), task table and audit table with domain packs, sort, bulk-select and pagination | `op-list` `op-records` `op-tasks` `op-audit-log` `blk-op-record-table` `pack-crm` | design-ops-templates, design-render-template |
| COV-02 | ops | Master-detail | Legacy split and detail patterns | Block-rendered record detail (overview and tabs), work queue split and approval inbox split | `op-split` `op-detail` `op-record` `op-work-queue` `op-approval-inbox` `blk-op-record-detail` | design-ops-templates |
| COV-03 | ops | Form | Legacy form pattern | Block-rendered record form (sections and compact) in the ERP and Inventory packs, with validation, saving and conflict modifiers | `op-form` `op-record-form` `blk-op-form-panel` `pack-erp` | design-ops-templates, design-foundation |
| COV-04 | ops | Wizard | Legacy wizard pattern | Unchanged legacy wizard, rendered by the v2 renderer under every theme | `op-wizard` | design-visual-library, design-render-template |
| COV-05 | ops | Drawer | Legacy drawer pattern | Unchanged legacy drawer, rendered by the v2 renderer under every theme | `op-drawer` | design-visual-library, design-render-template |
| COV-06 | ops | Approval | None (content review only) | Approval inbox with split and focused variants, decision panel and approval chain | `op-approval-inbox` `blk-op-inbox-list` `pack-erp` `pack-sales` | design-ops-templates |
| COV-07 | ops | Workflow | None | Workflow tracker with stages and checklist, activity timeline | `op-workflow` `blk-op-workflow-stages` `blk-op-activity-timeline` `pack-hrm` | design-ops-templates |
| COV-08 | ops | Task management | Board pattern only | Grouped and table task lists with owners, due dates and flags | `op-tasks` `blk-op-task-list` `pack-crm` `pack-hrm` | design-ops-templates |
| COV-09 | ops | Work queue | Generic split pattern | Work queue split and table variants with claim and saving states | `op-work-queue` `blk-op-stat-strip` `pack-inventory` | design-ops-templates |
| COV-10 | ops | Calendar and scheduling | None | Month, week and agenda calendars | `op-calendar` `blk-op-calendar-month` `blk-op-calendar-week` `blk-op-calendar-agenda` | design-ops-templates |
| COV-11 | ops | Kanban | Single board pattern | Kanban columns with limits and swimlanes | `op-board` `op-kanban` `blk-op-kanban-board` `blk-op-kanban-lanes` `pack-sales` | design-ops-templates |
| COV-12 | ops | Hierarchy | Legacy tree and hierarchy patterns | Unchanged legacy tree and hierarchy patterns | `op-tree` `op-hierarchy` | design-visual-library |
| COV-13 | ops | Settings | Legacy settings pattern | Legacy settings plus role settings in the permissions template | `op-settings` `op-permissions` | design-visual-library, design-ops-templates |
| COV-14 | ops | Permissions | None (hierarchy selection only) | Permission matrix and role editor with read-only, validation and conflict states | `op-permissions` `blk-op-permission-matrix` | design-ops-templates |
| COV-15 | ops | Notifications | Conversation pattern only | Notification feed and digest with bulk-select | `op-notifications` `blk-op-notification-feed` `blk-op-notification-digest` | design-ops-templates |
| COV-16 | ops | Audit | None | Audit table and change record with before and after values | `op-audit-log` `blk-op-audit-trail` `blk-op-change-detail` | design-ops-templates |
| COV-17 | ops | CRM, ERP, HRM, Sales and Inventory content | Generic sample content | Five domain packs with consistent record identities across screens | `pack-crm` `pack-erp` `pack-hrm` `pack-sales` `pack-inventory` `blk-op-appbar` `blk-op-nav` `blk-op-page-header` `blk-op-filter-bar` | design-ops-templates |
| COV-18 | dashboard | Nine dashboards | One operational dashboard pattern | Executive, analytics, operations, sales, finance, inventory, customer, project and performance dashboards | `op-dashboard` `dash-executive` `dash-analytics` `dash-operations` `dash-sales` `dash-finance` `dash-inventory` `dash-customer` `dash-project` `dash-performance` | design-dashboard-templates |
| COV-19 | dashboard | KPI with period and comparison | KPI tiles without baseline | KPI tiles with period, comparison and change (points for percentages) | `blk-dash-kpis` `blk-dash-header` `pack-dash-executive` | design-charts, design-dashboard-templates |
| COV-20 | dashboard | Trend | None | Line and area trends with direct series labels | `blk-dash-trend` `pack-dash-analytics` | design-charts |
| COV-21 | dashboard | Comparison | None | Bar and grouped bars with target and baseline lines | `blk-dash-comparison` `pack-dash-sales` | design-charts |
| COV-22 | dashboard | Distribution | None | Histogram and donut distributions | `blk-dash-distribution` `pack-dash-customer` | design-charts |
| COV-23 | dashboard | Funnel | None | Funnel with step conversion | `blk-dash-funnel` `pack-dash-performance` | design-charts |
| COV-24 | dashboard | Drill-down | None | Filters plus a drill-down table | `blk-dash-filters` `blk-dash-table` `pack-dash-operations` | design-dashboard-templates |
| COV-25 | dashboard | Next action | None | Attention list with a next action per item and a narrative insight | `blk-dash-attention` `blk-dash-insight` `pack-dash-finance` `pack-dash-inventory` `pack-dash-project` | design-dashboard-templates |
| COV-26 | web | Nine landing page types | Eight single-purpose page patterns | SaaS, product, corporate, agency, service, ecommerce, portfolio, campaign and lead-gen pages | `web-product` `web-service` `web-page-saas` `web-page-product` `web-page-corporate` `web-page-agency` `web-page-service` `web-page-ecommerce` `web-page-portfolio` `web-page-campaign` `web-page-lead-gen` | design-landing-templates |
| COV-27 | web | Pricing | Pricing page pattern | Pricing and plan comparison sections inside landing pages | `web-pricing` `blk-web-pricing` `blk-web-comparison` `pack-web-saas` | design-landing-templates |
| COV-28 | web | Features | Feature-led product page | Feature grid, spotlight and steps sections | `blk-web-features` `blk-web-spotlight` `blk-web-steps` `blk-web-stats` | design-landing-templates |
| COV-29 | web | Testimonials | None | Testimonials, logo strip and case study sections | `blk-web-testimonials` `blk-web-logo-strip` `blk-web-case-study` | design-landing-templates |
| COV-30 | web | FAQ | FAQ page pattern | FAQ section inside landing pages | `web-faq` `blk-web-faq` | design-landing-templates |
| COV-31 | web | Contact | Contact page pattern | Contact form section with validation and saving, call-to-action band | `web-contact` `blk-web-contact-form` `blk-web-cta-band` `pack-web-lead-gen` | design-landing-templates |
| COV-32 | web | Full pages and composable sections | Whole-page patterns only | Every page composes header, hero and footer with reusable sections | `blk-web-site-header` `blk-web-hero` `blk-web-footer` `blk-web-team` `blk-web-product-grid` `blk-web-portfolio-grid` `pack-web-agency` `pack-web-campaign` `pack-web-corporate` `pack-web-ecommerce` `pack-web-portfolio` `pack-web-product` `pack-web-service` `web-editorial` `web-docs` `web-catalog` | design-landing-templates |
| COV-33 | theme | Nine theme directions | Six colour-led token sets | Nine v2 themes with distinct typography, spacing, radius, elevation, density and colour | `modern-minimalist` `ocean-depths` `arctic-frost` `forest-canopy` `golden-hour` `midnight-galaxy` `enterprise` `minimal` `modern-saas` `premium` `editorial` `creative` `dark` `high-contrast` `data-dense` | design-themes, design-tokens |
| COV-34 | theme | Brief to two or three options with a recommendation | Manual choice | Advisor returns distinct options with pros, cons, trade-off and a recommendation, or clarifying questions | `op-calendar` `dash-sales` `web-page-saas` | design-advisor |
| COV-35 | theme | Theme swap on the same layout | None | Gallery theme filter and same-data theme comparison rows | `op-approval-inbox` `dash-sales` `web-page-saas` | design-thumbnails, design-visual-browser |
| COV-36 | theme | Brand and token customization | None | Brand tokens from a colour, fonts and radius, CSS or DTCG import, token overrides with contrast adjustments | `enterprise` `modern-saas` | design-themes |
| COV-37 | theme | Editable frontend handoff | Written handoff spec only | Six-file package: preview HTML, design JSON, DTCG tokens, CSS variables, component map and states | `op-list` | design-handoff-contract, design-selection-v2 |
| COV-38 | review | Rubric with evidence, severity, impact, fix and re-verify | Review v1 findings | Rubric v2 findings validated by the review contract | `op-approval-inbox` | design-review-v2 |
| COV-39 | review | Objective findings separate from taste | Mixed findings | Measured craft scores with capture provenance, judgement kept separate | `dash-executive` | design-review-v2, visual-craft |
| COV-40 | benchmark | Before and after benchmark | None | Deterministic 33-case benchmark (9 clean, 18 defect, 6 insufficient): defect recall 5 of 18 at the baseline, 18 of 18 now; 3 defect false positives at the baseline, 0 now; 0 clean false positives; insufficient-evidence accuracy 4 of 6 at the baseline, 6 of 6 now | `pack-crm` `pack-dash-sales` `pack-web-saas` | design-review-benchmark |

## Known limits

- Wizard, drawer, tree, hierarchy, settings, files, messages, review and the
  legacy web pages keep their legacy patterns; they gain v2 themes through the
  renderer but no new content packs.
- Dark-mode chart ramps reuse the light sequential and diverging ramps until the
  theme schema gains per-mode chart values.
