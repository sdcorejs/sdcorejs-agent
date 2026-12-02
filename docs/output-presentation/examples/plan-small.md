# Plan · Hiển thị số hợp đồng đã chọn

`đã duyệt` 2026-11-27 · 3 task · 1 phase · track angular · spec `docs/specs/ctr-430.md`

## Phạm vi

Thêm "Đã chọn N hợp đồng" vào thanh thao tác của danh sách hợp đồng.

## Task

1. **TASK-001** CREATE `contracts-web:src/libs/contracts/bulk-action-bar.component.spec.ts` — test RED · AC-001, AC-002
2. **TASK-002** EDIT `contracts-web:src/libs/contracts/bulk-action-bar.component.ts` · AC-001, AC-002
3. **TASK-003** EDIT `contracts-web:src/assets/i18n/vi.json`, `en.json` · AC-001

## Kiểm chứng

- `npm run test -- bulk-action-bar`
- Thủ công: chọn 3 dòng, thấy "Đã chọn 3 hợp đồng"

<sub>Không cần duyệt riêng: không đổi package, env hay migration.</sub>

<details>
<summary>plan_context · dữ liệu máy</summary>

Ví dụ trích các trường của `plan_context` từ bàn giao đã duyệt. Bản bàn giao để thực thi có đầy đủ thông tin.

```yaml
plan_context:
  schema_version: 2
  source: sdcorejs-plan
  track: angular
  task_count: 3
  phase_count: 1
  dependency_changes: { required: false, packages: [], approval_required: false }
  env_changes: { required: false, files: [], approval_required: false }
  migration_changes: { required: false, description: null, approval_required: false }
  approval: { approved: true, approved_at: 2026-11-27T10:04:00Z }
```

</details>
