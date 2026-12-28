## [FE] Hiển thị số hợp đồng đã chọn trên thanh thao tác

`contracts/CTR-430/fe/01` · **2 điểm** · Sẵn sàng · Gợi ý: Hà Phạm

**TL;DR** — Khi chọn nhiều hợp đồng, thanh thao tác hiện "Đã chọn N hợp đồng" để người dùng biết thao tác hàng loạt áp dụng cho bao nhiêu dòng. Không đổi các nút thao tác.

> [!NOTE]
> Code đã đọc ở `7c2e9b4`, cũ hơn `main` 14 commit. Xem lại `bulk-action-bar.component.ts` trước khi làm.

### Hoàn thành khi

- [ ] **AC-001** Chọn N dòng thì hiện "Đã chọn N hợp đồng"
- [ ] **AC-002** Bỏ chọn hết thì dòng chữ ẩn đi

### Đầu việc

- [ ] `bulk-action-bar.component.ts` — thêm số lượng đã chọn
- [ ] Khóa i18n `contracts.bulk.selected` (vi, en)

---

- **Ước lượng:** 2 điểm · ui_surface 1 · test_effort 1 · regression_risk 0
- **Nguồn:** CTR-430 · code `7c2e9b4` (stale, 14 commit)
- **Đã kiểm tra, không có:** phụ thuộc, cần xác nhận, rủi ro
