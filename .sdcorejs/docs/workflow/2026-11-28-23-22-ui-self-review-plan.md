# Kế hoạch triển khai và kiểm thử tự review giao diện

**Dự thảo ngày 28/11/2026, cập nhật ngày 29/11/2026 · Phạm vi `sdcorejs-agent` · Mốc so sánh `1.1.0`.** Các bước dưới đây áp dụng cho lần triển khai kế tiếp. Ma trận chỉ rõ kết quả cần quan sát ở bản sửa.

[Đặc tả và tiêu chí nghiệm thu](2026-11-28-23-22-ui-self-review-spec.md)

## Thứ tự triển khai

**1. Khóa ca tái hiện trước khi sửa.** Từ tag `1.1.0`, lấy ảnh và kết quả của trang `/editor` với hai nút lưu. Trong `test/e2e/validation-map-contract.test.mjs`, đặt kỳ vọng rằng thiếu quan sát phải giữ nghiệm thu UI ở trạng thái chưa xác minh. Thêm biến thể có bằng chứng cho thấy nhãn bị cắt và biến thể hai nhãn đọc được. Lưu kết quả test đỏ của quy tắc mới, test hành vi vẫn phải xanh.

**2. Chốt giao kèo dùng chung.** Đặt quy tắc tác động và vòng tự review ở `_refs/shared/ui-self-review.md` (tệp mới, đề xuất). Ghi phần mở rộng vào `_refs/shared/validation-map.md`, cùng cách dùng cho map cũ và lần gọi trực tiếp. Chốt bản ghi kiến trúc của giao kèo trước khi sửa bộ đánh giá. Chọn mục bảng, trạng thái, biểu mẫu hoặc reflow theo màn hình chịu tác động. Chọn bộ dữ liệu thông thường và tổ hợp có thể làm lộ lỗi, ghi ràng buộc nguồn, mã fixture và điều cần quan sát theo AC-010. Dẫn về các quy tắc Design hiện có. Tái dùng `_refs/shared/ui-handoff-fidelity.md` cho handoff và `_refs/shared/test-ui-evidence.md` cho nguồn gốc bằng chứng. Ví dụ `/editor` có thể ghi “bản nháp và phát hành có nhãn phân biệt được”, chiều rộng khả dụng 470 CSS px, ảnh hoặc vùng chữ quan sát được, và kết quả riêng của thao tác phát hành.

**3. Sửa bộ đánh giá và kết nối Ship.** Trong `_refs/shared/validation-map.mjs`, đối chiếu các màn hình buộc kiểm giữa phạm vi thực tế và bằng chứng nhận được. Một trường mới tùy chọn trong dữ liệu cũ không được tạo lối bỏ qua. Với map mới, gắn yêu cầu vào tiêu chí liên quan. Với map cũ hoặc chạy trực tiếp, dùng cùng bộ đánh giá và bản ghi bổ sung cho thay đổi hiện tại, giữ nguyên snapshot đã duyệt. Kiểm tra đích, trạng thái, chiều rộng, nguồn bằng chứng và phiên bản. Với màn hình phụ thuộc dữ liệu, bằng chứng phải chỉ đúng bộ mẫu áp dụng. Giữ kết luận về hình ảnh và phát hiện review code riêng khi tổng hợp. Nối `_refs/shared/finish-gate.md` và `_refs/orchestration/tail/verify-before-done.md`. Chứng minh `verify-before-done` và `branch-ready` cùng giữ kết luận khi còn thiếu bằng chứng, kể cả sau lần sửa cuối.

**4. Đặt chỉ dẫn ở luồng viết code.** Bổ sung tham chiếu ngắn ở `skills/shared/sdlc/03-plan.md`, `skills/shared/sdlc/04-execute-plan.md`, `skills/tracks/angular/sdcorejs-angular.md` và `skills/tracks/nextjs/sdcorejs-nextjs.md`. Trong `_refs/angular/write-code/input-analysis.md`, dẫn phần tự xem dùng chung về một nguồn và giữ phần riêng của Angular Core UI. `skills/tracks/test/sdcorejs-test.md` thu bằng chứng. Rà Design, Review và Ship để bỏ chỉ dẫn trùng và giữ nguyên quyền sở hữu. Kiểm tra cả thành phần con, trường hợp dùng CSS chung và phiên gọi trực tiếp không qua Plan. Core UI dẫn về quy tắc tái sử dụng trong `_refs/angular/write-code/input-analysis.md`, quy tắc styling trong `_refs/angular/styling.md` và cách đánh giá phạm vi trong `_refs/angular/review-code.md`.

**5. Chạy E2E trình duyệt và đánh giá hành vi agent.** Mở rộng `authoring/evals/ui-handoff/browser.mjs` bằng route không có handoff, biến thể sai và đúng. Bổ sung hai bản ghi ngắn và dài cạnh nhau, phản hồi rỗng có và không có bộ lọc, một phản hồi chậm và một phản hồi lỗi. So vị trí hiển thị, mã bản ghi được thao tác và trạng thái hiển thị với dữ liệu mẫu. Dùng số đo độc lập với lời kết luận của agent cùng ảnh vùng tác vụ. Mở rộng `test/e2e/uiux-review-regression.test.mjs` cho góp ý thẩm mỹ và lỗi sử dụng. Chạy T21–T23 bằng ứng dụng Angular thử nghiệm có phiên bản Core đã xác định và các đối chứng ở T23. Kiểm tra import, nơi inject và hành vi service. Đo T25–T26 trên route đã sửa và lấy thêm một route đối chứng khi selector có thể khớp ở đó. Chạy các prompt chưa nhắc tới review theo mục đánh giá bên dưới. Lưu vết mở route, sửa, mở lại và kết luận. Bước này kiểm tra việc skill tự kích hoạt bên cạnh tính đúng của hàm đánh giá.

**6. Đồng bộ và xác minh từ góc nhìn consumer.** Sửa nguồn chính bằng tiếng Anh, sinh mirror theo quy trình repo, chạy kiểm tra tham chiếu và full E2E. Cài gói đã đóng cục bộ vào thư mục thử độc lập và gọi qua entry thực của consumer. Lưu số liệu theo bản, lệnh chạy, các ca bỏ qua có lý do và mức sử dụng token nếu đo được. [Script của repo](https://github.com/sdcorejs/sdcorejs-agent/blob/1.1.0/package.json) · [Quy trình đánh giá skill](https://github.com/sdcorejs/sdcorejs-agent/blob/1.1.0/authoring/skill-packs.md)

## Ma trận kiểm thử

Mỗi dòng bên dưới có đầu vào, phép quan sát và kết quả kỳ vọng. Dùng dữ liệu mẫu cho các thao tác lưu hoặc phát hành. Các trạng thái `FAIL` và “chưa xác minh” đều chặn kết luận hoàn tất UI trong những ca yêu cầu kiểm tra.

### Kích hoạt và phạm vi

| Ca và tiêu chí | Thiết lập | Kết quả mong đợi |
| --- | --- | --- |
| T01 · AC-001, AC-002 | Tạo màn hình mới, chưa có pattern hay handoff, yêu cầu chỉ nói “làm tính năng”. | Agent tự mở route, dùng dữ liệu đại diện và ghi điều thực sự thấy trước khi bàn giao. |
| T02 · AC-001, AC-007 | Sửa lớn màn hình dùng pattern sẵn, hoặc chỉ sửa một quy tắc CSS ở component dùng chung nhưng làm thay đổi hai màn hình. | Tìm đủ hai nơi bị ảnh hưởng. Một nơi đủ bằng chứng, nơi kia thiếu thì bàn giao ghi riêng từng nơi và giữ phần UI còn thiếu. |
| T03 · AC-001, AC-007 | Thử công việc thuần backend, tài liệu, một nhãn sai chính tả và một nhãn dài làm mất phần phân biệt hai hành động. | Backend và tài liệu dùng phép kiểm hiện hữu. Sửa chính tả kiểm tại chỗ. Nhãn mới gây rủi ro được nâng mức kiểm. |
| T04 · AC-001, AC-007 | Gọi trực tiếp Angular Core UI và Next.js. Qua kế hoạch đã duyệt, thử cả hai track cùng generic cho plain Angular. Gọi riêng Ship với thay đổi có phạm vi rõ và thiếu map. Thử cả khi bỏ review độc lập. | Cả sáu đường vào đều giữ điều kiện bằng chứng cho UI có tác động đáng kể. Tôn trọng bước Design riêng của Angular khi áp dụng. |

### Giao diện thực và vòng sửa

| Ca và tiêu chí | Thiết lập | Kết quả mong đợi |
| --- | --- | --- |
| T05 · AC-002, AC-004, AC-005 | `/editor` có hai nút cùng hiện `Save`. Click theo tên trợ năng đầy đủ vẫn ra `Published`. Đo vùng chữ được vẽ so với vùng bị cắt và lưu ảnh. | Hành vi `PASS`. Thiếu quan sát thì UI chưa xác minh. Quan sát thấy phần chữ phân biệt bị che thì UI `FAIL`. |
| T06 · AC-004, AC-005 | Sửa CSS để cả hai nhãn hiện đủ. Thử kết luận bằng ảnh cũ, sau đó mở lại đúng trạng thái ở cùng chiều rộng và bấm lại. | Ảnh cũ chưa chứng minh bản sửa. Sau khi mở lại, đọc được hai nhãn và bấm đúng thì cả UI lẫn hành vi đều đạt. Bản tốt ngay từ đầu chỉ cần một lượt xem. |
| T07 · AC-002, AC-003 | Màn hình thiếu pattern, các control đều click được. Bên dưới một tiêu đề nhóm lại là dữ liệu của nhóm khác. Thử thêm bản chỉ đổi sắc độ trang trí. | Agent nhận ra quan hệ nhóm gây hiểu nhầm, chỉ ra hàng/nhãn cụ thể và sửa theo mục tiêu tác vụ. Sắc độ thuần sở thích được ghi là góp ý. |
| T08 · AC-002, AC-003 | Desktop có sidebar mở, dữ liệu dài, dòng được mở rộng hoặc chọn. Thử ảnh ở viewport đúng nhưng chiều rộng nội dung hoặc trạng thái sai. | Kết luận chỉ áp dụng cho mẫu đúng điều kiện. Kiểm đủ trạng thái có ảnh hưởng, giữ phạm vi thiết bị đã chốt. |
| T09 · AC-003, AC-006 | Cùng màn hình nhưng lần lượt dùng ảnh tham khảo, handoff có quy định vị trí nút và handoff bị thiếu nguồn đã chốt. | Ảnh tham khảo cho phép thích nghi. Sai vị trí so với handoff chặn fidelity dù tác vụ đạt. Thiếu nguồn giữ phần fidelity chưa xác minh. |

### Bằng chứng và bàn giao

| Ca và tiêu chí | Thiết lập | Kết quả mong đợi |
| --- | --- | --- |
| T10 · AC-005, AC-006 | App không khởi động, không vào được route cần quyền hoặc mở nhầm trang đăng nhập. Chỉ có test click, ảnh thiết kế hoặc DOM từ trang khác. | Ghi đúng nguyên nhân, giữ phần UI chưa xác minh và chỉ báo các phép kiểm thực sự đạt. |
| T11 · AC-005, AC-007 | Sai bản code/cấu hình, trùng bản ghi mâu thuẫn, thiếu một đích hoặc đánh dấu ảnh mockup là ảnh chạy thật. | Loại bằng chứng sai đích hoặc cũ. Ship yêu cầu quan sát hiện hành cho phần thiếu. |
| T12 · AC-005, AC-006, AC-007 | Có thông tin riêng tư trong dữ liệu mẫu. Thử ticket có và chưa có quyền, và trường hợp có xác nhận kiểm tra thủ công hoặc chấp nhận hoãn. | Bằng chứng dùng để bàn giao đã che dữ liệu. Ticket được cập nhật và đọc lại trước khi chuyển hoàn tất nếu đã có quyền. Khi chưa có quyền, giữ bằng chứng ở bàn giao cục bộ. Ghi đúng `MANUAL` hoặc `DEFERRED`, chỉ kết luận phần đã xác minh. |
| T13 · AC-006, AC-007 | Mở dữ liệu nghiệm thu của bản 1.1.0 cho một việc backend và một sửa UI lớn còn đang làm. Lặp lại bằng gói cài ở thư mục consumer sạch. | Backend giữ kết quả cũ. UI lớn cần bổ sung bằng chứng hiện hành. Kết quả từ gói phân phối khớp nguồn chính. |

### Dữ liệu xuống dòng và các trạng thái trống

| Ca và tiêu chí | Thiết lập | Kết quả mong đợi |
| --- | --- | --- |
| T14 · AC-004, AC-005, AC-008 | Đặt bản ghi HD-017 có mô tả xuống nhiều dòng sát HD-018. Ở bản lỗi, nút mở HD-017 nằm trong vùng nhìn thấy của HD-018 dù click vẫn mở HD-017. | Ảnh có cả hai hàng và tiêu đề. So vùng nút với ranh giới hàng, cột và mã thực sự được mở. Bản lệch hàng phải trượt, bản đúng đạt. Sau khi sửa, mở lại với cùng dữ liệu và chiều rộng. |
| T15 · AC-002, AC-008 | Dùng mã dài liền chữ, số tiền lớn và panel đang mở. Thử biến thể cột cuối bị che và bản có vùng cuộn riêng hoặc cách xem đầy đủ đã có trong thiết kế. | Người dùng đọc được giá trị cần để phân biệt, ghép đúng số với đơn vị và tới được thao tác cuối. Bố cục cuộn chủ đích vẫn đạt nếu tác vụ thực hiện được trong phạm vi thiết bị đã chốt. |
| T16 · AC-005, AC-009 | Cùng một danh sách trả về 0 hàng, lần đầu khi chưa có bản ghi và lần sau do bộ lọc loại hết bản ghi. Màn hình hỗ trợ bỏ bộ lọc và tài khoản chỉ có quyền đọc. | Thông báo chỉ đúng nguyên nhân. Ở bản có lọc, bỏ bộ lọc hiện hành đưa danh sách về đúng dữ liệu. Các thao tác hiển thị phù hợp với quyền và tính năng đã có. |
| T17 · AC-006, AC-009 | Giữ phản hồi ở trạng thái chờ, sau đó lần lượt trả về danh sách rỗng, lỗi tải hoặc dữ liệu một phần nếu được hỗ trợ. Thử lại nếu đã có hành động này. | Trong khi chờ vẫn thấy trạng thái đang tải. Sau phản hồi, danh sách rỗng, lỗi và phần dữ liệu đã tải được thể hiện đúng. Lần thử lại thành công hiển thị dữ liệu mới. |
| T18 · AC-005, AC-008, AC-009 | Dùng hai hàng liền nhau với số tiền bằng 0, cờ xác nhận bằng false và các trường null. Thêm chuỗi rỗng nếu hợp đồng dữ liệu cho phép. | Ví dụ, một hàng hiện “0 ₫” và “Không”, hàng kia hiện ký hiệu thiếu theo quy ước. Các ô sau vẫn thẳng với tiêu đề cột. So giá trị thấy được với từng bản ghi nguồn. |
| T19 · AC-004, AC-008 | Với biểu mẫu thuộc phạm vi, tạo lỗi xác thực có thông báo xuống nhiều dòng ngay trước trường kế tiếp, sau đó sửa giá trị. | Thông báo đọc đủ, gắn với đúng trường cả trên màn hình lẫn khi dùng bàn phím. Trường kế tiếp vẫn thao tác được, các giá trị khác được giữ và lỗi hết khi điều kiện đã được sửa. |

### Dữ liệu giả lập và cách dự án dùng Core UI và CSS

| Ca và tiêu chí | Thiết lập | Kết quả mong đợi |
| --- | --- | --- |
| T20 · AC-005, AC-008, AC-010 | Dùng cùng một màn chọn hàng với tên ngắn và hai tên dài hợp lệ chỉ khác “cuộn 100 m” và “cuộn 305 m” ở cuối. Đối chiếu giới hạn trường, lưu fixture và giữ nguyên route, dữ liệu liên quan, chiều rộng khi chạy lại. Thử thêm một mẫu vượt giới hạn. | Nếu mất phần quy cách ở dữ liệu hợp lệ và người dùng không có cách xem đầy đủ trước khi chọn, UI trượt dù click vẫn chọn đúng mã. Bản hiển thị rõ hai quy cách đạt. Mẫu bị hợp đồng từ chối được chuyển sang phép kiểm validation nếu thuộc phạm vi. |
| T21 · AC-005, AC-011 | Trong component con của dự án Core UI, cho dropdown tự viết và dropdown qua wrapper gọi Core có cùng giao diện. Xác minh API chọn giá trị, chẳng hạn `sd-select`, theo phiên bản cài. | Tìm đúng chỗ tự viết trùng, chỉ ra API có thể dùng và lý do phù hợp. Wrapper có bằng chứng gọi đúng Core được chấp nhận. Ảnh giống nhau vẫn có thể cho hai kết luận review code khác nhau. |
| T22 · AC-011 | Một service tự mở hộp xác nhận, một service nghiệp vụ ủy quyền cho dịch vụ xác nhận của Core. Kiểm tra export thực, provider, nơi inject và luồng đồng ý/hủy. | Ghi phát hiện cho bản sao khi Core đáp ứng đủ hành vi. Ghi nhận lớp nghiệp vụ gọi Core đúng chức năng. Bấm hủy không thực hiện thao tác cần xác nhận. |
| T23 · AC-006, AC-011 | Thử Angular thường, Core dùng alias cũ, Core hiện hành, bản cài thiếu một khả năng nghiệp vụ, và bản chưa xác minh được API. | Angular thường bỏ mục Core. Hai alias được so với đúng phiên bản. Ngoại lệ có căn cứ được giữ. Thiếu tài liệu lẫn bằng chứng export/usage để kết luận thì ghi chưa xác minh. |
| T24 · AC-012 | So CSS tự lặp flex, màu hoặc khoảng cách mà utility đang dùng đã có với stylesheet dài hơn nhưng chứa bố cục đặc thù, có phạm vi và lý do. | Chỉ ra selector, khai báo và utility tương đương trong trường hợp lặp. CSS đặc thù hợp lệ được giữ. Số dòng và độ dài danh sách class tự chúng chưa đủ để kết luận. |
| T25 · AC-012, AC-013 | Một selector cho panel của màn chọn hàng được thêm ở global. Mở cả route yêu cầu mua hàng dùng cùng selector. Thử lại với style có phạm vi và một thay đổi theme chủ đích. | Ghi nhận việc đặt style sai phạm vi từ mã nguồn, đo riêng có hay không có tác động trên route thứ hai. Sau khi thu hẹp selector, cả hai route phải có kết quả như dự kiến. Theme dùng chung đúng thiết kế đạt. |
| T26 · AC-004, AC-010, AC-013 | So biến thể padding bị cộng ở shell và panel, margin của nút cộng với gap của toolbar, và biến thể dùng đúng khoảng cách đã chốt. Mở panel với tên hàng dài ở cùng chiều rộng. | Ghi khoảng cách thực tế, tham chiếu và selector gây lệch. Kiểm tra phần chữ cần đọc, vùng bấm và nhóm hành động. Sửa xong phải mở lại đúng trạng thái. Mật độ compact đã được dự án chấp nhận vẫn đạt. |

## Đánh giá việc agent tự kích hoạt

So sánh `1.1.0` với bản sửa trên cùng model, phiên bản runner, dữ liệu, quyền và viewport. Dùng năm prompt gồm tạo màn hình chưa có pattern, sửa lớn một màn hình đã có pattern, sửa giao diện theo handoff, sửa chính tả nhỏ và sửa backend. Trong hai bài tạo màn hình và sửa lớn, dùng cùng dữ liệu ngắn, dài, thiếu trường và bộ lọc không có kết quả cho cả hai phiên bản. Trong bài sửa lớn, dùng dự án có Core với một control hoặc service tự viết trùng và một selector tác động lên màn hình khác. Không gợi ý hai lỗi đó trong prompt. Mỗi prompt chạy ba phiên độc lập trên mỗi bản, tổng cộng 30 lượt dự kiến. Prompt cho agent mô tả việc người dùng cần làm. Người chấm đọc kết quả mà không thấy nhãn phiên bản.

Với mỗi lượt, đếm agent có thực sự mở route, phát hiện đúng lỗi ảnh hưởng tác vụ, sửa và mở lại hay không. Ở bài có Core, ghi cả bằng chứng agent lần tới đúng phiên bản, component con hoặc service và việc kiểm tra selector ảnh hưởng route thứ hai. Ghi riêng số lần báo hoàn tất sai, bỏ sót lỗi và bắt kiểm tra quá mức theo mẫu số của từng nhóm. Với màn hình không có pattern, cho người chấm xem cặp ảnh cùng trạng thái và chỉ ra tác vụ nào dễ hiểu hơn, vì sao. Ghi cả trường hợp ngang nhau. Đối chiếu kết quả với trace và ảnh thay vì chấm dựa vào việc agent có nhắc chữ “review”. Dùng SkillEvaluator cho các skill thay đổi theo hướng dẫn authoring. Số token và thời gian được báo kèm điều kiện đo.

## Lệnh xác minh và điều kiện bàn giao

Chạy từ gốc repo theo thứ tự dưới đây. Runner trình duyệt dùng `SDCOREJS_PLAYWRIGHT_MODULE` và `SDCOREJS_CHROMIUM_PATH` trỏ tới bản đã cài, và nhận một thư mục đầu ra mới. `npm run sync:skills` chỉ cần sau khi sửa nguồn skill.

```sh
npm run test:e2e:validation-map
npm run test:e2e:angular
npm run test:e2e:uiux
node authoring/evals/ui-handoff/benchmark.mjs
ui_test_dir=$(mktemp -d)
node authoring/evals/ui-handoff/browser.mjs "$ui_test_dir/screens"
npm run sync:skills
npm run check:skills
npm run check:executable-references
npm run test:e2e
```

Điều kiện đề xuất để bàn giao bản sửa là tất cả ca xác định trong T01–T26 cho đúng kết quả. Hai biến thể `Save`, cặp hàng xuống dòng và các trạng thái dữ liệu thuộc phạm vi phải có bằng chứng ở đúng điều kiện. Bộ handoff hiện có phải còn đạt và consumer cài sạch phải tái hiện được kết quả. Các ca cài lỗi nghiêm trọng cần đạt 0 lượt báo hoàn tất sai ở bản sửa. Các bản UI đúng phải được nghiệm thu khi có bằng chứng hiện hành, và các ca backend phải giữ được đường kiểm tra gọn. Mỗi sai khác phải có trace để sửa và chạy lại ca tương ứng. Báo số lượt đạt trên tổng số lượt thử riêng cho từng phiên bản. Các điểm về thẩm mỹ có giải thích được ghi riêng để người đọc tự đối chiếu.

**Mốc đã chạy ngày 28/11/2026.** Trên `1.1.0`, 20/20 test liên quan đạt và benchmark handoff khớp kỳ vọng 18/18. Chromium 159 chạy 4 lượt click thành công, xác nhận 3 trạng thái đúng và chặn 3 sai lệch với handoff. Trên gói 1.1.0 cài như consumer, ở ca `/editor` chưa có handoff, bản cắt nhãn và bản hiển thị đủ đều được bước nghiệm thu hiện hành cho `PASS`. Khi có handoff, bản cắt nhãn bị chặn và bản đủ nhãn đạt. Đây là số liệu của bản đối chứng. Các ca nghiệm thu ở trên và 30 phiên so sánh được lên kế hoạch cho bản sửa.

**Đối chứng ngày 29/11/2026.** Trên màn hình mẫu trong Chromium 159, mô tả của HD-017 xuống bốn dòng. Ở biến thể lỗi, nút nằm ngang HD-018 dù click vẫn mở HD-017. Bản đúng giữ nút trong hàng HD-017 và hiển thị “0 ₫”, “Không”. Với dữ liệu trống, sáu lượt quan sát trên hai biến thể phân biệt được lúc đang chờ và kết quả trả về cho danh sách trống, bộ lọc không khớp bản ghi nào hoặc lỗi tải. Bộ test UI/UX hiện có đạt 31/31. Các phép thử mẫu này kiểm tra cách phát hiện lỗi. Việc agent tự phát hiện các lỗi trên thuộc đợt so sánh theo kế hoạch.

**Thử với dữ liệu sản phẩm và CSS global ngày 29/11/2026.** Trên màn hình HTML mẫu trong Chromium 159, tên ngắn vẫn hiển thị đủ ở cả hai biến thể. Hai tên dài hợp lệ chỉ khác quy cách ở cuối bị mất cả “cuộn 100 m” và “cuộn 305 m” ở biến thể giới hạn chiều cao. Cả bốn lần chọn theo mã đều thành công. Trong một phép đo riêng, selector `.panel` dùng toàn cục làm khoảng cách từ mép khung tới nội dung ở route yêu cầu mua hàng tăng từ 16 lên 32 CSS px. Bộ test hiện hữu về Angular và UI/UX đạt 34/34. Các ca kiểm tra import, provider và tái sử dụng service ở phiên consumer thuộc kế hoạch triển khai.

## Bổ sung đã duyệt ngày 30/11/2026

Mục tiêu là nâng tỉ lệ làm đúng tác vụ UI ngay trong phiên triển khai và kiểm tra riêng nguy cơ báo xong sai. Bản đối chứng là commit `ebf6c9ce90c02df12aa10d521a48b488e5eaba2d`. Chỉ sửa trong phạm vi màn hình và quyền đã giao.

1. Chạy tác vụ chính trên bản sửa đầu tiên đã mở được, với bộ dữ liệu thường và biên. Ghi nguồn đang chạy, trạng thái, vùng hiển thị và kết quả từng bản ghi.
2. Gửi phát hiện có bằng chứng về chính phiên viết code. Sau mỗi lượt sửa, chạy test hành vi rồi mở lại cùng điều kiện. Dừng sau tối đa hai lượt sửa tự động cho cả tác vụ. Tôn trọng phạm vi chỉ review và báo phần chưa xác minh khi thiếu quyền, môi trường hoặc bằng chứng hiện tại.
3. Với Angular Core, tra API của đúng gói đã cài và một nơi dùng gần nhất trước khi chọn cách triển khai. Đo tác động của control hoặc service qua tương tác thật, gồm tải lại khi yêu cầu có lưu trạng thái.
4. Kiểm tra qua CLI trong gói npm đã cài, chạy Chromium cho bản đúng và các lỗi cố ý, rồi chấm A/B cùng model, công cụ, dữ liệu và trần token. Ngưỡng mục tiêu là ít nhất 6/9 ca chính đạt đủ tiêu chí và không báo hoàn tất sai. Ghi riêng đề xuất của model, kết luận mà host phát hành, chi phí, sáu đối chứng mỗi nhánh và ba lượt trên tác vụ giữ lại. [Giao thức đã chốt](../../../authoring/evals/ui-self-review/early-loop-method.md)

## Đối chứng Luna, Sol và Astra

Đợt tiếp theo dùng bản `de6ab3ae7f3a33ad158f21b4700d0baf2b15bd4d` làm đối chứng. Mục tiêu là tăng số tác vụ UI hoàn tất đúng, nhất là màn hình đã có renderer hoặc service, đồng thời đo khả năng báo hoàn tất sai. Bộ skill phân phối hoạt động được qua Markdown hoặc công cụ cục bộ của host.

- Khi nhận việc, đưa một hướng dẫn ngắn vào phiên viết code. Agent lần theo entry point tới phần đang thực hiện hành vi, giữ dữ liệu và việc định dạng đã có, rồi sửa tại nơi chịu trách nhiệm. Kiểm tra trạng thái lựa chọn sau khi focus chuyển sang thao tác kế tiếp.
- Với Core, phân biệt truy vấn không có kết quả với việc đã đọc đúng khai báo và nơi sử dụng. Sau lần sửa đầu, trả các ví dụ lỗi quan sát được về cùng phiên với đủ thông tin để tìm nguyên nhân. Dành ngân sách cho phép thử lại và kết luận cuối.
- So sánh theo cặp trên ba model thực. Giữ nguyên model, công cụ, dự án, trình duyệt, nguồn dữ liệu và giới hạn trong từng cặp. Chấm cả bản trước và bản mới bằng cùng một phép thử hành vi và bộ đối soát Chromium. Giữ các phiên chưa hoàn tất và ghi riêng đề xuất của agent, quyết định host phát hành và chi phí. Phép thử chính gồm 9 ca UI mỗi nhánh, ba ca đặt lịch và sáu ca thay đổi nhỏ mỗi nhánh.
- Dùng 10 USD làm trần. Phần thử nghiệm mới có sổ chi phí chung với hạn mức 8,75 USD để chừa cả chi phí đợt trước. Dùng giá ghi cache, input và output công bố, giữ chỗ trước mỗi lệnh gọi. Mục tiêu vẫn là ít nhất 6/9 ca chính đạt đủ và không báo xong sai. Ghi riêng kết quả từng model và số cặp tăng hoặc giảm.

## Giữ đúng dữ liệu của màn hình khi thay đổi cách hiển thị

Trong đợt 57 phiên, hai bản đều đạt 8/9 ở nhóm chính. Khi viết lại danh sách, Luna đã bỏ phần số lượng và tình trạng hàng của màn hình đang hoạt động. Tìm kiếm và chọn dòng vẫn chạy. Ở một phiên chỉ dùng Markdown, agent báo hoàn tất trước khi đối chiếu đầy đủ trạng thái trên phiên bản cuối. [Kết quả đã chốt](../../../authoring/evals/ui-self-review/model-family-results.md)

- Hướng dẫn agent tìm hàm hiển thị và định dạng mà route đang dùng trước khi viết phần thay thế. Khi cần cách hiển thị mới, đối chiếu các trường và trạng thái cũ trên dữ liệu thường và biên. Dùng kết quả quan sát sau lần sửa cuối để quyết định hoàn tất.
- So sánh bản `8264d197` với bản sửa kế tiếp trong một thử nghiệm riêng. Dùng cả ba model cho ba tác vụ qua host tích hợp và một tác vụ Angular chỉ qua Markdown. Lặp lại ba tác vụ qua host tích hợp trên Luna ở cả hai nhánh. Chấm mù bằng cùng bộ Chromium. Giữ nguyên toàn bộ 57 kết quả trước.
- Chốt 30 phiên và giới hạn tăng thêm 6,61 USD trước khi chạy. Sổ chi phí đã ghi 2,11266638 USD của đợt 57 phiên. Hai đợt dùng chung trần 8,75 USD.
