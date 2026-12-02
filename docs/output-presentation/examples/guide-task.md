---
artifact_kind: documentation-asset
module: contracts
title: Quyết toán nhiều hợp đồng
documentation_scope: task
documentation_audience: end-user
git_head: c84d1e0
coverage: { status: selected, total: 4, met: 3, partial: 1, missing: 0 }
---

# Quyết toán nhiều hợp đồng

Dành cho **kế toán trưởng**. Quyết toán tối đa 500 hợp đồng trong một lần và xem kết quả từng hợp đồng.

**Cần có:** quyền `CONTRACT_SETTLE_BATCH` · hợp đồng ở trạng thái Chờ quyết toán hoặc Quyết toán một phần

## Các bước

1. Mở **Hợp đồng › Danh sách**, lọc **Trạng thái quyết toán = Chờ quyết toán**.
2. Chọn các hợp đồng cần quyết toán. Thanh thao tác hiện "Đã chọn N hợp đồng".

   ![Danh sách hợp đồng, đã chọn 12 dòng](images/contract-list-selected.png)

3. Bấm **Quyết toán** và kiểm tra số hợp đồng trong hộp xác nhận.

> [!CAUTION]
> Bước 4 không hoàn tác được. Hợp đồng đã quyết toán không quay về trạng thái trước.

4. Bấm **Xác nhận quyết toán**.
5. Theo dõi tiến độ ở **Lô quyết toán**. Khi lô chạy xong, mở lô để xem kết quả từng hợp đồng.

**Kết quả:** hợp đồng thành công chuyển sang **Đã quyết toán**; hợp đồng lỗi giữ trạng thái cũ và có lý do trong chi tiết lô.

## Khi có lỗi

| Thông báo | Nguyên nhân | Cách xử lý |
|---|---|---|
| "Tối đa 500 hợp đồng mỗi lô" | Chọn quá 500 dòng | Chia thành nhiều lô |
| "Bạn không có quyền quyết toán" | Thiếu `CONTRACT_SETTLE_BATCH` | Liên hệ quản trị viên |

## Độ phủ yêu cầu

3/4 AC đạt, 1 AC một phần (AC-003: thiếu ảnh màn kết quả lô).

<details>
<summary>Chi tiết theo AC</summary>

| AC | Tiêu chí đã duyệt | Trạng thái | Ở mục |
|---|---|---|---|
| AC-001 | Tạo lô tối đa 500 hợp đồng | Đạt | Các bước |
| AC-002 | Lô quá 500 bị từ chối | Đạt | Khi có lỗi |
| AC-003 | Xem kết quả từng hợp đồng | Một phần | Các bước |
| AC-004 | Không có quyền thì bị chặn | Đạt | Khi có lỗi |

</details>

## Ảnh còn thiếu

- [ ] `images/batch-result.png` — màn kết quả lô sau khi chạy xong · bị chặn: staging chưa có lô hoàn tất
