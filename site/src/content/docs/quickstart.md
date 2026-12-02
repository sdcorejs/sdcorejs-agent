---
slug: quickstart
title: Cài đặt và kiểm tra lần đầu
description: Chọn một đường cài, giữ các tài liệu tham chiếu cùng bộ skill và kiểm tra trong một phiên agent mới.
section: Bắt đầu sử dụng
numbered: true
installStep: 2
next:
  - /docs/workflows/
  - /docs/recipes/feature/
  - /docs/troubleshooting/
---

## Chọn agent bạn dùng

Claude Code có plugin. Codex và OpenCode có bộ cài npm. Cursor và GitHub Copilot dùng bản repo gắn vào dự án. Nếu cần ZIP theo phiên bản, cài cho mọi dự án hoặc gỡ cài đặt, xem [hướng dẫn cài đặt](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/docs/INSTALLATION.md).

## Cài bộ skill

Giữ `_refs` cùng các skill. Hợp nhất phần hướng dẫn cần dùng với `AGENTS.md`, `CLAUDE.md` hoặc rules hiện có của dự án. Với OpenCode, dùng `--agent opencode` ở đường cài npm. Trên Windows dùng `npx.cmd`. [Lệnh cho từng agent](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/README.md#install).

## Kiểm tra trong phiên mới

Khởi động lại agent, mở dự án và chạy prompt chỉ đọc này trước khi giao việc viết code.

```text
Use sdcorejs-explore to summarize this repository and its verification commands.
Stay read-only and report anything you cannot verify.
```

> [!NOTE]
> Có file hướng dẫn trên đĩa chưa xác nhận agent đã nạp nó. Kiểm tra kết quả trong phiên mới.

- Agent chọn Explore ở chế độ chỉ đọc.
- Câu trả lời dẫn nguồn từ repo.
- Agent phân biệt lệnh tìm thấy với lệnh đã chạy.
