---
artifact_kind: documentation-asset
module: contracts
title: Quản trị quyền quyết toán
documentation_scope: role
documentation_audience: admin
git_head: c84d1e0
coverage: { status: gap, total: null, met: null, partial: null, missing: null }
---

# Quản trị quyền quyết toán

Dành cho **quản trị viên**. Cấp và thu hồi quyền quyết toán hợp đồng theo vai trò.

**Cần có:** quyền `ROLE_MANAGE`

## Vai trò và quyền

| Vai trò | Được làm | Quyền |
|---|---|---|
| Kế toán | Quyết toán từng hợp đồng | `CONTRACT_SETTLE` |
| Kế toán trưởng | Quyết toán hàng loạt, xem mọi lô | `CONTRACT_SETTLE`, `CONTRACT_SETTLE_BATCH` |
| Kiểm soát viên | Xem lô và kết quả, không quyết toán | `CONTRACT_SETTLE_VIEW` |

## Cấp quyền

1. Mở **Quản trị › Vai trò** và chọn vai trò.
2. Trong nhóm **Hợp đồng**, bật quyền cần cấp.
3. Bấm **Lưu**.

## Thu hồi quyền

1. Mở **Quản trị › Vai trò** và chọn vai trò.
2. Tắt quyền cần thu hồi, bấm **Lưu**.

> [!NOTE]
> **Chưa đánh giá độ phủ yêu cầu.** Module này chưa có spec đã duyệt. Bảng dưới là hành vi quan sát từ code, không phải AC đã duyệt.

## Hành vi quan sát được

| Nguồn | Hành vi | Bằng chứng |
|---|---|---|
| `settlement-batch.controller.ts` | `POST /api/settlement-batches` cần `CONTRACT_SETTLE_BATCH` | `@HasPermission('CONTRACT_SETTLE_BATCH')` |
| `contracts.routes.ts` | Màn **Lô quyết toán** cần `CONTRACT_SETTLE_VIEW` | `data.permission` |
| `role-form.component.ts` | Quyền nhóm theo module | `permissionGroups` |
