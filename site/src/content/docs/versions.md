---
slug: versions
title: Phiên bản và bằng chứng
description: Xác định phiên bản đang cài, tra nguồn của từng skill và xem bằng chứng kiểm thử.
---

## Tài liệu này áp dụng cho bản nào?

Các ví dụ cài đặt dùng **1.1.4**. Có 25 skill công khai. Mỗi trang skill dẫn tới file nguồn tại commit `be80059ddf6a09cbe177967283723ec9684e2f55`. Các công cụ soạn skill nội bộ nằm ngoài danh mục này.

## Kiểm tra bản bạn đang dùng

- **npm** — Đối chiếu phiên bản ghi trong lệnh cài với [gói npm](https://www.npmjs.com/package/sdcorejs-agent). Gói công khai được đóng từ tag. Workspace Node ở gốc repo dành cho maintainer.
- **Claude Code** — Chạy `claude plugin list --json`. Nếu bản cài vẫn ghi `0.8.0`, hãy kiểm tra cache theo [hướng dẫn cài đặt](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/docs/INSTALLATION.md#checking-a-claude-marketplace-installation). Tag nguồn 1.1.2 trước đây khai 0.8.0, còn ZIP phát hành ghi đúng 1.1.2.
- **Repo gắn vào dự án** — Đối chiếu commit trong dự án với tag hoặc commit bạn đã duyệt. Xem ZIP, checksum và ghi chú tại [GitHub Releases](https://github.com/sdcorejs/sdcorejs-agent/releases).

## Lớp bằng chứng nào đã có?

Repo có deterministic contract tests, Full E2E cho prepared environment và format ghi live-agent evidence. Đây là các khả năng kiểm chứng; trang docs không tuyên bố mọi layer đều đã chạy ở máy hoặc host của bạn.

- Một validator/offline fixture pass chứng minh case được chạy, không chứng minh provider/model hiện tại tương thích.
- Một screenshot chứng minh capture tại thời điểm đó, không chứng minh keyboard hoặc screen reader behavior.
- Agent host support cần transcript/tool versions và attestation của session hiện tại.
- Model identifiers, pricing và provider API behavior cần kiểm chứng hiện hành nếu scope sử dụng chúng.

Không có claim định lượng về token/cost savings, tốc độ hay success rate trên site. Recipes là ví dụ minh họa; không được trình bày như demo thực thi đã kiểm chứng.

## Nguồn chính

- [README & installation](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/README.md)
- [AGENTS.md & routing/scope](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/AGENTS.md)
- [System registry & artifact roots](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/_refs/shared/system-registry.json)
- [AI-agent engines/capability manifest](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/_refs/ai-agent/manifest.json)
- [Validation posture](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/VALIDATION.md)
- [Real-agent evidence format](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/docs/REAL_AGENT_VALIDATION.md)

## Khi cập nhật docs

Chọn revision rõ ràng, đọc canonical source và kiểm tra commands/paths trước sửa prose. Cập nhật inventory/reference cùng nhau, chạy build và link checks, rồi kiểm tra responsive/keyboard. Không thay revision trong source links nếu chưa rà nội dung theo bản mới.
