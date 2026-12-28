## [FE] Hiển thị trạng thái quyết toán trên danh sách hợp đồng

`contracts/CTR-412/fe/01` · **3 điểm** · **Đang chờ API** · Gợi ý: Minh Trần

**TL;DR** — Thêm cột "Trạng thái quyết toán" và bộ lọc theo trạng thái vào danh sách hợp đồng. Kế toán biết hợp đồng nào đã quyết toán mà không cần mở từng hợp đồng.

> [!WARNING]
> **Đang chờ BE-CTR-415:** API chưa trả `settlementStatus`, `settledAt` và chưa lọc được theo `settlementStatus[]`. Trong lúc chờ: dựng UI với dữ liệu mock.

### Hoàn thành khi

- [ ] **AC-001** Cột hiển thị đúng nhãn cho cả 3 trạng thái
- [ ] **AC-002** Lọc theo một hoặc nhiều trạng thái chỉ trả hợp đồng khớp
- [ ] **AC-003** Hover "Đã quyết toán" hiện ngày quyết toán
- [ ] **AC-004** Hợp đồng chưa có dữ liệu quyết toán hiển thị "—"

### Trạng thái quyết toán

```mermaid
stateDiagram-v2
  direction LR
  [*] --> PENDING
  PENDING --> PARTIAL
  PENDING --> SETTLED
  PARTIAL --> SETTLED
```

| Giá trị | Nhãn | Hiển thị |
|---|---|---|
| `PENDING` | Chờ quyết toán | badge trung tính |
| `PARTIAL` | Quyết toán một phần | badge cảnh báo |
| `SETTLED` | Đã quyết toán | badge thành công, tooltip `settledAt` dd/MM/yyyy |
| `null` | — | chữ "—" |

### Đầu việc

- [ ] `contract-list.component.ts` — thêm cột `settlementStatus`
- [ ] `contract-filter.component.ts` — thêm bộ lọc trạng thái
- [ ] Tạo `shared/settlement-status-badge.component.ts`
- [ ] Khóa i18n `contracts.settlement.*` (vi, en)

### Phạm vi

- **Có:** cột trạng thái trên `/contracts`, bộ lọc, tooltip ngày quyết toán
- **Không:** xuất Excel, thao tác quyết toán

**Cần chốt (không chặn):** `PARTIAL` có cần hiển thị % đã quyết toán? Hỏi PO Lan Nguyễn. Tạm không hiển thị.

---

- **Ước lượng:** 3 điểm · ui_surface 1 · test_effort 2 · regression_risk 0
- **Gợi ý assignee:** Minh Trần — đã sửa `contract-list` gần nhất
- **Độ tin cậy:** verified · code `a1f3c9e` ngày 2026-11-28
- **Nguồn:** PRD §3.2 (2026-11-28) · OpenAPI staging (2026-11-27) · **chưa đọc được** Figma "Contract list v2"
- **Truy vết:** CTR-412 · BE-CTR-415 · QA-CTR-418
- **Đã kiểm tra, không có:** rủi ro
