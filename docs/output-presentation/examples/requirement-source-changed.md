---
id: CTR-412
title: Trạng thái quyết toán trên danh sách hợp đồng
status: active
version: 0.2.0
owner: "Lan Nguyễn"
created_at: 2026-11-28
updated_at: 2026-12-01
sources:
  - type: ticket_snapshot
    name: "CTR-412 rev 10298"
    path_or_url: ".sdcorejs/tickets/5b1e0c2d…/snapshots/c41d7e2a….json"
  - type: spec
    name: "Spec CTR-412"
    path_or_url: "docs/specs/ctr-412.md"
---

# CTR-412 · Trạng thái quyết toán trên danh sách hợp đồng

`active` · v0.2.0 · owner Lan Nguyễn · cập nhật 2026-12-01

**Mục tiêu** — Là kế toán, tôi muốn xem trạng thái quyết toán ngay trên danh sách hợp đồng, để không phải mở từng hợp đồng.

> [!CAUTION]
> **Ticket đã đổi sau khi spec được duyệt.** Rev 10234 → 10298: PO thêm comment yêu cầu hiển thị % với `PARTIAL`. Spec chưa đổi. Product cần quyết định sửa spec, hoãn yêu cầu, hay giữ nguyên kèm lý do.

> [!NOTE]
> Đây là bản đọc. Nguồn chính thức là snapshot ticket rev 10298 và spec `docs/specs/ctr-412.md` (approval `sha256:v1:9a0e41c7…`).

```mermaid
flowchart LR
  T["Ticket rev 10298"] -. đã đổi .-> SPEC["Spec"]
  SPEC --> PLAN["Plan"] --> CODE["Code"] --> TEST["Test"]
  classDef done fill:#e3f1e6,stroke:#3d8b53,color:#1d4a2a
  classDef changed fill:#fbe9e7,stroke:#c8352b,color:#7a1f18
  class SPEC,PLAN,CODE,TEST done
  class T changed
```

## Kiểm tra chấp nhận · đã duyệt

| ID | Kiểm tra |
|---|---|
| AC-001 | Cột hiển thị đúng nhãn cho cả 3 trạng thái |
| AC-002 | Lọc theo một hoặc nhiều trạng thái chỉ trả hợp đồng khớp |
| AC-003 | Hover "Đã quyết toán" hiện ngày quyết toán |
| AC-004 | Hợp đồng chưa có dữ liệu quyết toán hiển thị "—" |

## Đề xuất · chưa duyệt

| ID | Đề xuất | Nguồn |
|---|---|---|
| AC-005 | `PARTIAL` hiển thị % đã quyết toán, làm tròn số nguyên | `comment:c-8812` |

---

- **Truy vết:** spec `docs/specs/ctr-412.md` · plan `docs/plans/ctr-412.md` · code `a1f3c9e` · test `contract-list-status.e2e.ts`
- **Snapshot trước:** rev 10234 · `8a77f19e…a2b3c4d5`
- **Chưa có thông tin:** user guide, technical doc
