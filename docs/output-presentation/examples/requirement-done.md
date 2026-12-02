---
id: CTR-430
title: Hiển thị số hợp đồng đã chọn
status: done
version: 1.0.0
owner: "Hà Phạm"
created_at: 2026-11-26
updated_at: 2026-12-01
sources:
  - type: ticket_snapshot
    name: "CTR-430 rev 10311"
    path_or_url: ".sdcorejs/tickets/2d7a9c4e…/snapshots/6f1e3d5c….json"
---

# CTR-430 · Hiển thị số hợp đồng đã chọn

`done` · v1.0.0 · owner Hà Phạm · cập nhật 2026-12-01

**Mục tiêu** — Là người dùng danh sách hợp đồng, tôi muốn biết đang chọn bao nhiêu hợp đồng trước khi thao tác hàng loạt.

> [!NOTE]
> Đây là bản đọc. Nguồn chính thức là snapshot ticket rev 10311 và spec `docs/specs/ctr-430.md`.

```mermaid
flowchart LR
  REQ["CTR-430"] --> SPEC["Spec"] --> PLAN["Plan"] --> CODE["Code"] --> TEST["Test"] --> UG["User guide"]
  classDef done fill:#e3f1e6,stroke:#3d8b53,color:#1d4a2a
  class REQ,SPEC,PLAN,CODE,TEST,UG done
```

## Kiểm tra chấp nhận

| ID | Kiểm tra | Bàn giao |
|---|---|---|
| AC-001 | Chọn N dòng thì hiện "Đã chọn N hợp đồng" | PASS · receipt 2026-12-01 |
| AC-002 | Bỏ chọn hết thì dòng chữ ẩn đi | PASS · receipt 2026-12-01 |

<details>
<summary><b>Yêu cầu và phạm vi</b></summary>

| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| CTR-430-FR-001 | Hiện số hợp đồng đang chọn trên thanh thao tác | must |

- **Không gồm:** đổi các nút thao tác hàng loạt

</details>

---

- **Truy vết:** spec `docs/specs/ctr-430.md` · plan `docs/plans/ctr-430.md` · code `c84d1e0` · test `contract-bulk-selected.e2e.ts` · user guide `user-guides/contracts/contracts.md`
- **Nguồn:** CTR-430 rev 10311
