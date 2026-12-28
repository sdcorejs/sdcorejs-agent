> [!IMPORTANT]
> **Bàn giao CTR-412 · MANUAL** — 3/4 AC tự động PASS. AC-004 kiểm thủ công vì staging chưa có hợp đồng thiếu dữ liệu quyết toán.

Đã hiển thị trạng thái quyết toán và bộ lọc theo trạng thái trên danh sách hợp đồng.

| Màn hình | Trạng thái | Kết quả | Bằng chứng |
|---|---|---|---|
| `/contracts` | lọc `SETTLED` | `PASS` | `ui-evidence/contract-list-settled` |
| `/contracts` | không có dữ liệu | `PASS` | `ui-evidence/contract-list-empty` |

| AC | Nội dung | Kiểm thử | Kết quả |
|---|---|---|---|
| AC-004 | Không có dữ liệu thì hiển thị "—" | thủ công | **`MANUAL`** |
| AC-001 | Nhãn 3 trạng thái | browser-e2e | `PASS` |
| AC-002 | Lọc theo trạng thái | browser-e2e | `PASS` |
| AC-003 | Tooltip ngày quyết toán | browser-e2e | `PASS` |

<details>
<summary><b>Nguồn và bằng chứng</b></summary>

- **Code:** `a1f3c9e` · run `2026-11-30-01`
- **Bằng chứng thủ công:** `manual-2026-11-30`
- **Ticket:** rev 10234
- **Snapshot:** `.sdcorejs/tickets/5b1e0c2d9a7f4e3b8c6d1a0f2e9b7c4d3a5f8e1b0c7d6a9f2e4b3c8d1a7f6e5b/snapshots/8a77f19e3c2b4d5a6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5.json`

</details>

<!-- sdcorejs-delivery:9f2c71d0b6e4a8f3c5d2e1b7a9046c3e8f1d2b5a7c9e0f4a6b8d1c3e5f7a9b2c -->
