> [!TIP]
> **Bàn giao CTR-433 · PASS** — 3/3 AC tự động PASS.

> [!WARNING]
> **Còn 2 khác biệt so với thiết kế**
> - Ô chọn ngày dùng `sd-date-range` có sẵn, chưa có nút "Hôm nay" như bản thiết kế
> - Khoảng cách giữa hai ô ngày là 8px, thiết kế là 12px

Đã thêm bộ lọc khoảng ngày theo **ngày quyết toán** (PO chốt ngày 2026-11-29) vào danh sách hợp đồng.

| Màn hình | Trạng thái | So với thiết kế | Bằng chứng |
|---|---|---|---|
| `/contracts` | chọn 01/11 – 30/11 | 2 khác biệt | `ui-evidence/contract-filter-range` |
| `/contracts` | ngày đến trước ngày từ | khớp | `ui-evidence/contract-filter-range-error` |

<details>
<summary><b>3 AC · browser-e2e · PASS</b></summary>

| AC | Nội dung | Kiểm thử | Kết quả |
|---|---|---|---|
| AC-001 | Chỉ hiện hợp đồng trong khoảng, tính cả hai đầu | browser-e2e | `PASS` |
| AC-002 | Ngày đến trước ngày từ thì báo lỗi | browser-e2e | `PASS` |
| AC-003 | Xóa bộ lọc thì trở lại danh sách đầy đủ | browser-e2e | `PASS` |

</details>

<details>
<summary><b>Nguồn và bằng chứng</b></summary>

- **Code:** `e52b7f1` · run `2026-12-01-04`
- **Ticket:** rev 10307
- **Snapshot:** `.sdcorejs/tickets/7c3f1a5e9b2d4c6a8f0e1d3b5a7c9e2f4d6b8a0c1e3f5a7d9b2c4e6f8a0d1b3c/snapshots/4b8e2d6f0a1c3e5b7d9f2a4c6e8b0d1f3a5c7e9b2d4f6a8c0e1b3d5f7a9c2e4b.json`

</details>

<!-- sdcorejs-delivery:5a1c3e7b9d0f2a4c6e8b1d3f5a7c9e0b2d4f6a8c1e3b5d7f9a0c2e4b6d8f1a3c -->
