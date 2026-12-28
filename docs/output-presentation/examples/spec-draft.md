# Spec - Quyết toán hàng loạt - 2026-12-01 09:30

`draft` · revision 1 · 4 AC (1 thủ công) · kiến trúc: required · track nestjs

> [!IMPORTANT]
> **Cần duyệt kiến trúc trước khi lập plan.** Tín hiệu: thêm queue mới, đổi contract dùng chung `ContractDto`.

> [!NOTE]
> AC-004 kiểm thủ công vì cần dữ liệu gần production cho lô 500 hợp đồng.

**Tóm tắt**

- **Mục tiêu:** kế toán quyết toán tối đa 500 hợp đồng trong một yêu cầu
- **Phạm vi:** module `settlement` (API tạo lô, job xử lý, endpoint trạng thái)
- **File:** 6 tạo, 1 sửa
- **Chấp nhận:** 4 tiêu chí, 1 thủ công
- **Ngoài phạm vi:** màn chọn hợp đồng, báo cáo lô
- **Rủi ro:** `ContractDto` dùng chung bởi 3 service

## Problem & Goals

Kế toán quyết toán từng hợp đồng một; cuối kỳ mất nhiều giờ. Mục tiêu: một yêu cầu xử lý tối đa 500 hợp đồng, xem được kết quả từng hợp đồng.

## Requirements

- R-001 — API nhận danh sách hợp đồng và tạo lô quyết toán · nguồn CTR-440 · owner `contracts-api`
- R-002 — Job xử lý từng hợp đồng, ghi kết quả từng dòng · nguồn PRD §4.1

## Decisions

- D-001 — Xử lý đồng bộ hay job nền? Chọn job nền qua queue `settlement-batch` · lý do: lô 500 vượt timeout 30 s của gateway

## Assumptions

- A-001 — Queue `settlement-batch` có trên staging trước khi test · độ tin cậy medium · kiểm bằng OPS-77

## Architecture gate classification

- Status: required
- Signals: `public-api-contract`, `queue-topic-contract`
- Rationale: thêm queue và đổi `ContractDto` dùng chung

## Non-goals

- Màn chọn hợp đồng (FE-CTR-441)

## Architecture

API tạo bản ghi lô và đẩy `batchId` vào queue; job xử lý từng hợp đồng và ghi `settlement_batch_item`.

## Stack profile and technology assumptions

- Track: nestjs
- Stack profile: `plain-nestjs`
- Profile evidence: `@nestjs/core`, `BullModule` trong `settlement.module.ts`
- Technology assumptions: `@nestjs/bullmq` (inferred)

## File structure

- `src/migrations/1733-settlement-batch.ts` — tạo
- `src/modules/settlement/entities/settlement-batch.entity.ts` — tạo
- `src/modules/settlement/settlement-batch.controller.spec.ts` — tạo
- `src/modules/settlement/settlement-batch.controller.ts` — tạo
- `src/modules/settlement/settlement-batch.job.ts` — tạo
- `test/settlement-batch.e2e-spec.ts` — tạo
- `src/modules/contracts/dto/contract.dto.ts` — sửa

## Acceptance criteria

| ID | Tiêu chí | Kiểm |
|---|---|---|
| AC-001 | Tạo lô 500 hợp đồng trả `batchId` | tự động |
| AC-002 | Lô quá 500 bị từ chối với lỗi rõ ràng | tự động |
| AC-003 | Job xong thì từng hợp đồng có kết quả | tự động |
| AC-004 | Lô 500 hợp đồng xong trong 10 phút | thủ công |

## Risks & mitigations

- **Risk:** đổi `ContractDto` ảnh hưởng `billing`, `report`, `notification` → **Mitigation:** chạy contract test của cả ba

## Out of scope (deferred)

- Báo cáo lô — hoãn đến khi kế toán chốt mẫu báo cáo

<details>
<summary>spec_context · dữ liệu máy</summary>

Ví dụ trích các trường liên quan đến bố cục. Bản bàn giao thực tế chứa đầy đủ `spec_context`.

```yaml
spec_context:
  source: sdcorejs-spec
  track: nestjs
  stack_profile: plain-nestjs
  architecture_gate:
    valid: true
    required: true
    status: required
    signals: [public-api-contract, queue-topic-contract]
    bypass: null
    rationale: thêm queue và đổi ContractDto dùng chung
  contract_id: ctr-440-settlement-batch
  acceptance_criteria_count: 4
  manual_criteria_count: 1
  approval: { approved: false, approved_at: null, approval_source: explicit-user-choice, instruction_reference: null, document_review_performed: false }
  change_control: { revision: 1, supersedes: null, change_reason: null }
```

</details>
