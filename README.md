# Test Timer

Đồng hồ đếm ngược tối giản để luyện bài test năng lực (93 câu · 42 phút). Không cần cài thư viện, backend hay tài khoản.

## Cấu trúc bài thi

| Phần thi | Câu | Thời gian | Tốc độ mục tiêu |
| --- | ---: | ---: | ---: |
| Numerical Reasoning | 12 | 10 phút | 50 giây/câu |
| Verbal Reasoning | 15 | 10 phút | 40 giây/câu |
| Abstract Reasoning | 50 | 10 phút | 12 giây/câu |
| Critical Thinking | 16 | 12 phút | 45 giây/câu |

## Cách sử dụng

- Chọn **Toàn bài** hoặc luyện riêng một phần, rồi bấm **Bắt đầu**.
- Mặc định, mỗi phần có đồng hồ riêng. Khi hết giờ, phần kế tiếp tự bắt đầu ngay; thời gian dư khi kết thúc sớm không được cộng sang phần sau.
- Chỉ bật **Chờ xác nhận giữa các phần** nếu hệ thống thi có thông báo nghỉ. Khi đó, bấm **Bắt đầu phần tiếp theo** để tính giờ phần mới.
- Chọn kiểu hiển thị **Theo dõi thủ công** hoặc **Quan sát thụ động** trước khi bắt đầu.
- Trong chế độ thủ công, bấm **+1 câu đã làm** và **−1 câu** để theo dõi tiến độ thủ công. Nhịp cho câu còn lại là thời gian còn lại chia cho số câu chưa đánh dấu, làm tròn xuống. Đây không phải điểm bài thi.
- Cảnh báo đổi màu khi còn 60 và 10 giây; bật âm thanh nếu muốn nghe tiếng báo. Trình duyệt có thể hạn chế âm thanh ở tab nền.
- Phiên luyện không có nút tạm dừng; có thể kết thúc phần hoặc đặt lại sau khi xác nhận.
- Mốc hết giờ được lưu bằng thời gian tuyệt đối, nên đồng hồ không khởi động lại khi tải lại trang hoặc khi đổi tab. Tiến trình được lưu cục bộ bằng localStorage nếu trình duyệt cho phép. Nên dùng một tab duy nhất.

## Quan sát thụ động

Để tự luyện mà không phải cập nhật số câu thủ công, chọn **Quan sát thụ động** trong **Kiểu hiển thị**. Sau khi bắt đầu:

- Đồng hồ tự cập nhật tiến độ mục tiêu: `floor(thời gian đã dùng × số câu / thời gian phần thi)`.
- Các mốc tiến độ được đánh dấu theo thời gian đã dùng; mốc tiếp theo được làm nổi bật.
- Không hiển thị nút cộng/trừ câu, không ghi nhận số câu đã làm thực tế, và báo cáo cuối phiên chỉ hiển thị thời gian.
- Âm thanh mặc định tắt riêng cho chế độ này; có thể bật nếu muốn.
- Với chế độ toàn bài mặc định, đồng hồ tự chuyển phần mà không cần thao tác. Nếu bật chờ xác nhận giữa các phần, bạn vẫn phải bấm bắt đầu khi phần mới sẵn sàng.
- Đây là công cụ luyện tập độc lập, không tự đồng bộ với đồng hồ của nền tảng thi. Chỉ sử dụng trong bài thi thật nếu được quy định cho phép.

| Phần thi | Các mốc thời gian đã dùng → số câu mục tiêu |
| --- | --- |
| Numerical | 2:30 → 3 · 5:00 → 6 · 7:30 → 9 · 10:00 → 12 |
| Verbal | 2:00 → 3 · 4:00 → 6 · 6:00 → 9 · 8:00 → 12 · 10:00 → 15 |
| Abstract | 2:00 → 10 · 4:00 → 20 · 6:00 → 30 · 8:00 → 40 · 10:00 → 50 |
| Critical | 3:00 → 4 · 6:00 → 8 · 9:00 → 12 · 12:00 → 16 |

## Chạy trên máy

Mở `index.html` trong trình duyệt, hoặc chạy:

```bash
python3 -m http.server 8000
```

Truy cập http://localhost:8000.

## GitHub Pages

Trong repository, vào **Settings → Pages**, chọn **Deploy from a branch**, branch `main`, thư mục `/(root)`, rồi **Save**. Sau khi Pages triển khai thành công, website sẽ có địa chỉ https://ptquanh.github.io/Timer/.

## Kiểm thử

```bash
node --test tests/*.test.cjs
```

Kiểm thử state machine: cấu trúc bài thi, chuyển phần sát thời điểm hết giờ, vượt nhiều phần khi tab bị treo, chế độ chờ xác nhận, luyện riêng, đánh dấu câu, kết thúc sớm và phục hồi dữ liệu, công thức tiến độ mục tiêu và mốc thời gian từng phần.

Kiểm thử kết nối giao diện: thao tác nút bấm, cảnh báo, tải lại, kết quả và đổi giao diện bằng DOM giả lập; kiểm tra thêm chế độ quan sát thụ động, chuyển phần và lưu trạng thái.
