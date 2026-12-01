## [FE] Lọc danh sách hợp đồng theo khoảng ngày

`contracts/CTR-433/fe/01` · **3 điểm** · **Bị chặn** · Gợi ý: Minh Trần

**TL;DR** — Thêm bộ lọc khoảng ngày (từ – đến) vào danh sách hợp đồng để kế toán đối chiếu theo kỳ.

> [!CAUTION]
> **Cần chốt trước khi làm:** lọc theo **ngày ký** hay **ngày quyết toán**? Hỏi PO Lan Nguyễn. Câu trả lời đổi field API và nhãn bộ lọc.

> [!WARNING]
> **Đang chờ BE-CTR-436:** `GET /api/contracts` chưa nhận `fromDate`, `toDate`. Trong lúc chờ: dựng component chọn khoảng ngày, chưa nối API.

### Hoàn thành khi

- [ ] **AC-001** Chọn khoảng ngày thì chỉ hiện hợp đồng nằm trong khoảng, tính cả hai đầu
- [ ] **AC-002** Ngày "đến" trước ngày "từ" thì báo lỗi, không gửi request
- [ ] **AC-003** Xóa bộ lọc thì trở lại danh sách đầy đủ

### Đầu việc

- [ ] `contract-filter.component.ts` — thêm khoảng ngày
- [ ] Dùng lại `sd-date-range` có sẵn
- [ ] Đồng bộ `fromDate`, `toDate` lên query string

### Quy tắc và dữ liệu

| Nhãn | Field | Quy tắc |
|---|---|---|
| Từ ngày | `fromDate` · date | dd/MM/yyyy, tính từ 00:00 |
| Đến ngày | `toDate` · date | dd/MM/yyyy, tính đến 23:59, không trước `fromDate` |

### Phạm vi

- **Có:** bộ lọc từ – đến, lưu trên URL
- **Không:** khoảng ngày đặt sẵn (tháng này, quý này)

---

- **Ước lượng:** 3 điểm · ui_surface 1 · test_effort 2 · regression_risk 0
- **Gợi ý assignee:** Minh Trần — vừa làm `contract-filter`
- **Độ tin cậy:** verified · code `a1f3c9e` ngày 2026-11-28
- **Nguồn:** CTR-433 · PRD §3.4 · OpenAPI staging (2026-11-27)
- **Truy vết:** CTR-433 · BE-CTR-436
- **Đã kiểm tra, không có:** rủi ro
