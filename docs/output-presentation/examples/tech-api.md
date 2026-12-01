---
documentation_scope: feature
documentation_audience: api-consumer
doc_type: api-reference
git_head: a1f3c9e
---

# API lô quyết toán

Tạo lô quyết toán nhiều hợp đồng và theo dõi kết quả. Base path `/api`, xác thực bằng Bearer token.

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/settlement-batches` | `CONTRACT_SETTLE_BATCH` | Tạo lô |
| `GET` | `/settlement-batches/{batchId}` | `CONTRACT_SETTLE_VIEW` | Tiến độ và kết quả |

## POST /settlement-batches

```http
POST /api/settlement-batches
Authorization: Bearer <TOKEN>
Content-Type: application/json

{ "contractIds": ["C-1001", "C-1002"] }
```

Trả `202`:

```json
{ "batchId": "B-2026-0412", "status": "QUEUED", "total": 2 }
```

| Mã | Khi nào |
|---|---|
| `400` | `contractIds` rỗng hoặc quá 500 phần tử |
| `403` | Thiếu quyền `CONTRACT_SETTLE_BATCH` |
| `409` | Có hợp đồng đã quyết toán |

## GET /settlement-batches/{batchId}

Trả `200`:

```json
{
  "batchId": "B-2026-0412",
  "status": "RUNNING",
  "done": 1,
  "total": 2,
  "items": [
    { "contractId": "C-1001", "result": "SETTLED" },
    { "contractId": "C-1002", "result": "PENDING" }
  ]
}
```

`status` đi theo thứ tự `QUEUED` → `RUNNING` → `DONE` hoặc `FAILED`.

| Mã | Khi nào |
|---|---|
| `403` | Thiếu quyền `CONTRACT_SETTLE_VIEW` |
| `404` | Không có lô với `batchId` này |

> [!NOTE]
> **Chưa xác minh từ code:** phân trang `items` khi lô lớn, giới hạn tần suất gọi. Không mô tả cho đến khi có bằng chứng.

## Câu hỏi mở

- Lô `FAILED` có trả lỗi của từng hợp đồng trong `items` không?
