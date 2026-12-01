---
documentation_scope: feature
documentation_audience: maintainer
doc_type: architecture-note
git_head: a1f3c9e
---

# Kiến trúc: quyết toán hàng loạt bằng job nền

**Quyết định:** xử lý lô quyết toán bằng job nền qua queue `settlement-batch`, không xử lý đồng bộ trong request.

```mermaid
sequenceDiagram
  participant FE
  participant API as SettlementBatchController
  participant Q as Queue settlement-batch
  participant Job as SettlementBatchJob
  participant DB
  FE->>API: POST /settlement-batches
  API->>DB: tạo settlement_batch (QUEUED)
  API->>Q: đẩy batchId
  API-->>FE: 202 batchId
  Q->>Job: batchId
  Job->>DB: quyết toán từng hợp đồng, ghi item
  FE->>API: GET /settlement-batches/:batchId
```

## Bối cảnh

Quyết toán một hợp đồng gọi 3 service (`billing`, `report`, `notification`), mỗi lần 300–800 ms theo log staging. Lô 500 hợp đồng xử lý đồng bộ sẽ vượt timeout 30 s của gateway.

## Đánh đổi

| Phương án | Được | Mất |
|---|---|---|
| Đồng bộ trong request | Đơn giản, có kết quả ngay | Vượt timeout với lô lớn |
| **Job nền qua queue** (chọn) | Không bị giới hạn timeout, thử lại được từng hợp đồng | Phải theo dõi tiến độ, thêm hạ tầng queue |

## Hệ quả

- FE phải poll `GET /settlement-batches/:batchId`.
- Thêm phụ thuộc vào queue; staging cần OPS-77.
- **Suy luận:** lô 500 hợp đồng mất khoảng 3–7 phút, ước từ thời gian mỗi hợp đồng. Chưa đo thực tế.

## Thành phần

| Thành phần | Vai trò | Nguồn |
|---|---|---|
| `SettlementBatchController` | Nhận yêu cầu, tạo lô | `src/modules/settlement/settlement-batch.controller.ts` |
| `SettlementBatchJob` | Xử lý từng hợp đồng | `src/modules/settlement/settlement-batch.job.ts` |
| `BullModule` | Đăng ký queue | `src/modules/settlement/settlement.module.ts` |

## Câu hỏi mở

- Giới hạn số job chạy song song trên production?
