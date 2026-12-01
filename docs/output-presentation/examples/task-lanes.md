## [BE] API và job quyết toán hàng loạt

`contracts/CTR-440/be/01` · **8 điểm** · **Đang chờ 2 việc** · Gợi ý: Tuấn Lê

**TL;DR** — Cho phép kế toán quyết toán nhiều hợp đồng trong một lần. API nhận yêu cầu, job chạy nền xử lý từng hợp đồng và ghi kết quả; FE theo dõi tiến độ qua endpoint trạng thái.

> [!CAUTION]
> **Rủi ro:** thêm `settlementStatus` vào `ContractDto` ảnh hưởng 3 service dùng chung: `billing`, `report`, `notification`. Cần chạy lại contract test của cả ba.

> [!WARNING]
> **Đang chờ:** OPS-77 cấu hình queue `settlement-batch` trên staging; KT-12 kế toán chốt quy tắc làm tròn. Trong lúc chờ: viết API, schema và job với queue cục bộ.

### Tổng quan · PO, quản lý

Kế toán hiện quyết toán từng hợp đồng một. Sau task này, một yêu cầu quyết toán được tối đa 500 hợp đồng, kết quả từng hợp đồng xem được khi job chạy xong.

- **Có:** API tạo lô, job xử lý, endpoint trạng thái, audit log
- **Không:** màn chọn hợp đồng (FE-CTR-441), xuất báo cáo lô

**Cần chốt (không chặn):** lô lỗi một phần thì thử lại cả lô hay chỉ phần lỗi? Hỏi PO. Tạm: chỉ phần lỗi.

### Triển khai · Dev

```mermaid
flowchart LR
  OPS["OPS-77 · queue"] -. đang chờ .-> BE["BE-01 · API và job"]
  KT["KT-12 · quy tắc làm tròn"] -. đang chờ .-> BE
  BE --> FE["FE-CTR-441 · màn chọn lô"]
  BE --> QA["QA-CTR-442 · E2E"]
```

| Endpoint | Mô tả |
|---|---|
| `POST /api/settlement-batches` | Tạo lô, trả `batchId` |
| `GET /api/settlement-batches/{batchId}` | Tiến độ và kết quả từng hợp đồng |

- [ ] Migration bảng `settlement_batch`, `settlement_batch_item`
- [ ] `SettlementBatchController` — 2 endpoint trên
- [ ] `SettlementBatchJob` — xử lý từng hợp đồng, tối đa 500
- [ ] Thêm `settlementStatus` vào `ContractDto`
- [ ] Quyền `CONTRACT_SETTLE_BATCH`
- [ ] Audit log cho mỗi hợp đồng được quyết toán
- [ ] Phát event `contract.settled`
- [ ] Contract test cho `billing`, `report`, `notification`
- [ ] Cập nhật OpenAPI

### Kiểm thử · QA

| AC | Kiểm gì | Tầng |
|---|---|---|
| AC-001 | Tạo lô 500 hợp đồng trả `batchId` | api-e2e |
| AC-002 | Lô quá 500 bị từ chối với lỗi rõ ràng | api-e2e |
| AC-003 | Job xong thì từng hợp đồng có kết quả | integration |
| AC-004 | Không có quyền `CONTRACT_SETTLE_BATCH` thì trả 403 | api-e2e |

<details>
<summary><b>Tham chiếu</b></summary>

- **Ước lượng:** 8 điểm · ui_surface 0 · test_effort 3 · regression_risk 3
- **Gợi ý assignee:** Tuấn Lê — owner module `settlement`
- **Độ tin cậy:** verified · code `a1f3c9e` ngày 2026-11-28
- **Nguồn:** CTR-440 · PRD §4.1 · OpenAPI staging (2026-11-27)
- **Truy vết:** CTR-440 · OPS-77 · KT-12 · FE-CTR-441 · QA-CTR-442

</details>
