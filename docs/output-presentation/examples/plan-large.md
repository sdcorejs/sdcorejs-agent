# Plan · Quyết toán hàng loạt

`chờ duyệt` · revision 1 · 6 task · 3 phase · track nestjs · spec `.sdcorejs/specs/nestjs/2026-12-01-09-30-ctr-440.md`

> [!IMPORTANT]
> **Cần duyệt riêng trước khi chạy:** migration `settlement_batch`, `settlement_batch_item` · package `@nestjs/bullmq` · biến môi trường `SETTLEMENT_QUEUE_URL` trong `.env.example`.

## Phạm vi

API tạo lô và job xử lý quyết toán tối đa 500 hợp đồng. Không gồm màn chọn hợp đồng (FE-CTR-441).

```mermaid
flowchart LR
  subgraph P1["Phase 1 · Dữ liệu"]
    T1["TASK-001 migration"] --> T2["TASK-002 entity"]
  end
  subgraph P2["Phase 2 · API và job"]
    T3["TASK-003 test RED"] --> T4["TASK-004 controller"]
    T3 --> T5["TASK-005 job"]
  end
  subgraph P3["Phase 3 · Kiểm thử"]
    T6["TASK-006 api-e2e"]
  end
  T2 --> T3
  T4 --> T6
  T5 --> T6
  classDef par stroke-width:2px,stroke-dasharray:5 3
  class T4,T5 par
```

TASK-004 và TASK-005 chạy song song được (viền nét đứt).

## Task

### Phase 1 · Dữ liệu

1. **TASK-001** CREATE `contracts-api:src/migrations/1733-settlement-batch.ts` — tạo 2 bảng
2. **TASK-002** CREATE `contracts-api:src/modules/settlement/entities/settlement-batch.entity.ts`, EDIT `contracts-api:src/modules/contracts/dto/contract.dto.ts` — thống nhất dữ liệu lô trước khi viết controller và job

### Phase 2 · API và job

3. **TASK-003** CREATE `contracts-api:src/modules/settlement/settlement-batch.controller.spec.ts` — viết test RED trước
4. **TASK-004** CREATE `contracts-api:src/modules/settlement/settlement-batch.controller.ts`
5. **TASK-005** CREATE `contracts-api:src/modules/settlement/settlement-batch.job.ts`

### Phase 3 · Kiểm thử

6. **TASK-006** CREATE `contracts-api:test/settlement-batch.e2e-spec.ts` — kiểm tra luồng tạo lô và đo thời gian xử lý theo AC-004 trong bước kiểm chứng thủ công

## AC → task

| AC | 001 | 002 | 003 | 004 | 005 | 006 |
|---|---|---|---|---|---|---|
| AC-001 Tạo lô 500 hợp đồng trả `batchId` | ● | ● | ● | ● | | ● |
| AC-002 Lô quá 500 bị từ chối với lỗi rõ ràng | | | ● | ● | | ● |
| AC-003 Job xong thì từng hợp đồng có kết quả | ● | ● | ● | | ● | |
| AC-004 Lô 500 hợp đồng xong trong 10 phút | | | | | ● | ● |

## Kiểm chứng

- `npm run test -- settlement-batch`
- `npm run test:e2e -- settlement-batch`
- Thủ công (AC-004): dùng dữ liệu gần production, đo từ lúc tạo lô 500 hợp đồng đến khi job ghi đủ 500 kết quả. Lô phải hoàn tất trong 10 phút.

<details>
<summary>plan_context · dữ liệu máy</summary>

Ví dụ trích các trường liên quan đến bố cục. Bản bàn giao để thực thi chứa đầy đủ `plan_context`.

```yaml
plan_context:
  schema_version: 2
  source: sdcorejs-plan
  contract_id: ctr-440-settlement-batch
  approved_spec_path: .sdcorejs/specs/nestjs/2026-12-01-09-30-ctr-440.md
  track: nestjs
  stack_profile: plain-nestjs
  task_count: 6
  phase_count: 3
  dependency_changes: { required: true, packages: ["@nestjs/bullmq"], approval_required: true }
  env_changes: { required: true, files: [".env.example"], approval_required: true }
  migration_changes: { required: true, description: "settlement_batch, settlement_batch_item", approval_required: true }
  execution_policy: auto
  parallel_candidates: { allowed: true, units: ["TASK-004", "TASK-005"] }
  approval: { approved: false, approved_at: null }
  change_control: { revision: 1, supersedes: null, change_reason: null }
```

</details>
